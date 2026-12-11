#!/usr/bin/env bash
# Server hardening for a shared Ubuntu host (Tecolote, Lighthouse, the watch sites, Caddy).
#   sudo ./deploy/harden.sh              audit: read-only report of what would change
#   sudo ./deploy/harden.sh apply        apply (asks before keeping the firewall)
#   sudo ./deploy/harden.sh apply --yes  no prompts (the firewall still keeps your current ports open)
# Safe on a shared box: it only filters INPUT in its own nftables table (forwarding, NAT, docker and
# VPN rules are untouched), it leaves every port that is listening today open, and it will not turn
# off SSH passwords unless the sudo user has an authorized key. Originals of every file it
# changes go to /root/harden-backup-<time>/. Re-run any time; it is idempotent.
# Environment: HARDEN_ALLOW="943/tcp 1194/udp"   extra ports to open (listening ports are kept anyway)
#              HARDEN_IGNOREIP="203.0.113.7"     addresses fail2ban never bans (put your own here)
#              HARDEN_SWAPOFF=1                  disable swap (stops memory paging to disk)
#              HARDEN_SKIP="firewall ssh"        skip sections: firewall ssh fail2ban updates sysctl logs swap
set -uo pipefail
APPLY=0; YES=0
for a in "$@"; do
  case $a in
    apply) APPLY=1;;
    audit) APPLY=0;;
    --yes) YES=1;;
    *) sed -n '2,13p' "$0"; exit 1;;
  esac
done
[[ $EUID -eq 0 ]] || { echo "run with sudo"; exit 1; }
BK=/root/harden-backup-$(date +%Y%m%d-%H%M%S)
skip() { [[ " ${HARDEN_SKIP:-} " == *" $1 "* ]]; }
hdr()  { printf '\n== %s\n' "$*"; }
ok()   { printf '  ok     %s\n' "$*"; }
note() { printf '  NOTE   %s\n' "$*"; }
todo() { printf '  TODO   %s\n' "$*"; }
chg()  { if (( APPLY )); then printf '  done   %s\n' "$*"; else printf '  would  %s\n' "$*"; fi; }
run()  { if (( APPLY )); then "$@"; fi; }
pkg()  { if (( APPLY )); then DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "$@" >/dev/null; fi; }

# put <path> [mode]: write stdin to path (backing up the old file). Returns 1 when nothing changed.
put() {
  local f=$1 m=${2:-644} tmp
  tmp=$(mktemp); cat >"$tmp"
  if [[ -f $f ]] && cmp -s "$tmp" "$f"; then ok "$f is already set"; rm -f "$tmp"; return 1; fi
  if (( APPLY )); then
    if [[ -f $f ]]; then mkdir -p "$BK$(dirname "$f")"; cp -a "$f" "$BK$f"; fi
    install -D -m "$m" "$tmp" "$f"
  fi
  chg "write $f"; rm -f "$tmp"; return 0
}

# --- facts ---------------------------------------------------------------
SSH_PORTS=$(sshd -T 2>/dev/null | awk '$1=="port"{print $2}' | sort -un | tr '\n' ' ')
SSH_PORTS=${SSH_PORTS:-22 }
listeners() {   # proto/port for sockets reachable from outside
  ss -H -tuln 2>/dev/null | awk '{ n=split($5,a,":"); p=a[n]; ad=substr($5,1,length($5)-length(p)-1);
    if (ad ~ /^127\./ || ad=="[::1]" || ad ~ /%lo$/) next; print $1"/"p }' | sort -u |
    grep -vE '^udp/(68|546|5353)$' || true
}
SU=${SUDO_USER:-}; SUHOME=""
[[ -n $SU ]] && SUHOME=$(getent passwd "$SU" | cut -d: -f6)
printf 'mode: %s   ssh port(s): %s  sudo user: %s\n' "$( ((APPLY)) && echo APPLY || echo AUDIT)" "$SSH_PORTS" "${SU:-none}"

# --- audit: things only a human can fix ------------------------------------
hdr "audit"
echo "  listening on a public address:"; listeners | sed 's/^/           /'
EMPTY=$(awk -F: '($2==""){print $1}' /etc/shadow | tr '\n' ' ')
[[ -n $EMPTY ]] && todo "account(s) with an empty password: $EMPTY" || ok "no empty passwords"
U0=$(awk -F: '($3==0 && $1!="root"){print $1}' /etc/passwd)
[[ -n $U0 ]] && todo "extra UID 0 account(s): $U0" || ok "only root has UID 0"
[[ -s /root/.ssh/authorized_keys ]] && note "root has authorized SSH keys ($(wc -l </root/.ssh/authorized_keys) line(s)); review them"
if lsblk -rno TYPE 2>/dev/null | grep -q crypt; then ok "disk encryption (dm-crypt) present"
else todo "no full-disk encryption: a seized disk is readable. Needs an encrypted volume or a reinstall; a script cannot add it"; fi
[[ -f /var/run/reboot-required ]] && todo "reboot pending (kernel or libc update)"
ls /var/log/auth.log /var/log/syslog >/dev/null 2>&1 && note "auth.log and syslog are on disk with ssh and sudo history and source IPs (the 'logs' section erases them hourly)"
command -v docker >/dev/null && note "docker present: published container ports bypass host firewalls; check 'docker ps'"
ss -H -tln 2>/dev/null | awk '$4 ~ /:2019$/ && $4 !~ /^127\./ && $4 !~ /^\[::1\]/' | grep -q . && todo "Caddy admin API (2019) is reachable from outside"
SECUP=$(apt-get -s upgrade 2>/dev/null | grep -c '^Inst .*-security' || true)
(( SECUP > 0 )) && note "$SECUP security update(s) waiting"

# --- ssh -----------------------------------------------------------------
if ! skip ssh; then
  hdr "ssh"
  HAVEKEY=0
  if [[ -n $SU && $SU != root && -s $SUHOME/.ssh/authorized_keys ]] && id -nG "$SU" | grep -qwE 'sudo|admin'; then HAVEKEY=1; fi
  SSHCONF=$(mktemp)
  {
    echo "# Written by deploy/harden.sh. 00- sorts first so it wins over cloud-init's 50- file."
    echo "MaxAuthTries 3"; echo "LoginGraceTime 20"; echo "PermitEmptyPasswords no"
    echo "X11Forwarding no"; echo "ClientAliveInterval 300"; echo "ClientAliveCountMax 2"
    if (( HAVEKEY )); then
      echo "PasswordAuthentication no"; echo "KbdInteractiveAuthentication no"; echo "PermitRootLogin no"
    fi
  } >"$SSHCONF"
  (( HAVEKEY )) || todo "no sudo user with an SSH key found; run this via sudo from your own account after adding ~/.ssh/authorized_keys. Passwords and root login left as they are"
  if put /etc/ssh/sshd_config.d/00-harden.conf 644 <"$SSHCONF" && (( APPLY )); then
    if sshd -t 2>/dev/null; then
      (( YES )) || echo "  Open a SECOND ssh session now to confirm key login works before you close this one."
      systemctl reload ssh 2>/dev/null || systemctl reload sshd 2>/dev/null
      sshd -T | grep -E '^(passwordauthentication|permitrootlogin|maxauthtries) ' | sed 's/^/           /'
    else
      echo "  sshd rejected the config; restoring."
      if [[ -f $BK/etc/ssh/sshd_config.d/00-harden.conf ]]; then cp -a "$BK/etc/ssh/sshd_config.d/00-harden.conf" /etc/ssh/sshd_config.d/00-harden.conf
      else rm -f /etc/ssh/sshd_config.d/00-harden.conf; fi
    fi
  fi
  rm -f "$SSHCONF"
fi

# --- firewall (own nftables table; input only) -----------------------------
if ! skip firewall; then
  hdr "firewall"
  TCP=" 80 443 "; UDP=" 443 "
  for p in $SSH_PORTS; do TCP+="$p "; done
  for l in $(listeners) ${HARDEN_ALLOW:-}; do
    case $l in tcp/*) TCP+="${l#*/} ";; udp/*) UDP+="${l#*/} ";; esac
  done
  TCP=$(tr ' ' '\n' <<<"$TCP" | grep -E '^[0-9]+$' | sort -un | paste -sd, -)
  UDP=$(tr ' ' '\n' <<<"$UDP" | grep -E '^[0-9]+$' | sort -un | paste -sd, -)
  RULES="# Written by deploy/harden.sh. Only the input hook; forwarding and NAT belong to other software.
add table inet harden
delete table inet harden
table inet harden {
  chain input {
    type filter hook input priority 0; policy drop;
    iif lo accept
    ct state established,related accept
    ct state invalid drop
    ip protocol icmp icmp type { echo-request, destination-unreachable, time-exceeded } limit rate 10/second accept
    meta l4proto ipv6-icmp accept
    udp sport 67 udp dport 68 accept
    udp sport 547 udp dport 546 accept
    tcp dport { $TCP } accept
    udp dport { $UDP } accept
  }
}"
  echo "  open tcp: $TCP   open udp: $UDP   (all other inbound is dropped)"
  pkg nftables
  put /etc/harden/firewall.nft 600 <<<"$RULES"
  if put /etc/systemd/system/harden-firewall.service 644 <<'UNIT'
[Unit]
Description=Host firewall (deploy/harden.sh)
Wants=network-pre.target
Before=network-pre.target
[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/usr/sbin/nft -f /etc/harden/firewall.nft
ExecStop=/usr/sbin/nft delete table inet harden
[Install]
WantedBy=multi-user.target
UNIT
  then run systemctl daemon-reload; fi
  if (( APPLY )); then
    if nft -c -f /etc/harden/firewall.nft; then
      nft -f /etc/harden/firewall.nft
      KEEP=1
      if (( ! YES )); then
        ans=""
        read -r -t 60 -p "  Firewall is live. Can you still reach the site and ssh? Type yes within 60s to keep it: " ans || true
        echo
        [[ $ans == yes ]] || KEEP=0
      fi
      if (( KEEP )); then systemctl enable harden-firewall.service >/dev/null 2>&1; chg "firewall kept and enabled at boot"
      else nft delete table inet harden; echo "  firewall rolled back (no confirmation)."; fi
    else echo "  nft rejected the rules; nothing applied."; fi
  fi
  if command -v ufw >/dev/null && ufw status 2>/dev/null | grep -q 'Status: active'; then note "ufw is also active; both apply, which is fine"; fi
fi

# --- fail2ban ------------------------------------------------------------
if ! skip fail2ban; then
  hdr "fail2ban (ssh)"
  pkg fail2ban
  F2B=0
  put /etc/fail2ban/jail.d/harden.local 644 <<EOF && F2B=1
[DEFAULT]
backend = systemd
banaction = nftables
banaction_allports = nftables[type=allports]
bantime = 1h
bantime.increment = true
bantime.maxtime = 7d
findtime = 10m
maxretry = 4
ignoreip = 127.0.0.1/8 ::1 ${HARDEN_IGNOREIP:-}
[sshd]
enabled = true
port = $(echo $SSH_PORTS | tr ' ' ',')
mode = aggressive
EOF
  put /etc/fail2ban/fail2ban.local 644 <<'EOF' && F2B=1
[Definition]
logtarget = SYSLOG
dbpurgeage = 1d
EOF
  if (( APPLY )); then
    systemctl enable fail2ban >/dev/null 2>&1
    if (( F2B )); then systemctl restart fail2ban; else systemctl start fail2ban 2>/dev/null || true; fi
  fi
fi

# --- automatic security updates ------------------------------------------
if ! skip updates; then
  hdr "automatic security updates"
  pkg unattended-upgrades
  put /etc/apt/apt.conf.d/52harden-unattended 644 <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
Unattended-Upgrade::Automatic-Reboot "false";
Unattended-Upgrade::Remove-Unused-Dependencies "true";
EOF
  if timedatectl show -p NTPSynchronized --value 2>/dev/null | grep -q yes; then ok "clock is synced"
  else note "clock is not NTP-synced (TLS needs it)"; run systemctl enable --now systemd-timesyncd >/dev/null 2>&1; fi
fi

# --- kernel, core dumps ---------------------------------------------------
if ! skip sysctl; then
  hdr "kernel and core dumps"
  if put /etc/sysctl.d/99-harden.conf 644 <<'EOF'
# ip_forward and rp_filter are left alone (VPNs and routers need their own values).
net.ipv4.tcp_syncookies = 1
net.ipv4.conf.all.accept_redirects = 0
net.ipv4.conf.default.accept_redirects = 0
net.ipv6.conf.all.accept_redirects = 0
net.ipv6.conf.default.accept_redirects = 0
net.ipv4.conf.all.send_redirects = 0
net.ipv4.conf.all.accept_source_route = 0
net.ipv6.conf.all.accept_source_route = 0
net.ipv4.conf.all.log_martians = 0
net.ipv4.icmp_echo_ignore_broadcasts = 1
net.ipv4.icmp_ignore_bogus_error_responses = 1
kernel.kptr_restrict = 2
kernel.dmesg_restrict = 1
kernel.unprivileged_bpf_disabled = 1
net.core.bpf_jit_harden = 2
kernel.kexec_load_disabled = 1
kernel.yama.ptrace_scope = 1
fs.protected_hardlinks = 1
fs.protected_symlinks = 1
fs.protected_fifos = 2
fs.protected_regular = 2
fs.suid_dumpable = 0
EOF
  then run sysctl --system >/dev/null; fi
  put /etc/security/limits.d/99-nocore.conf 644 <<'EOF' || true
* hard core 0
EOF
  put /etc/systemd/coredump.conf.d/99-none.conf 644 <<'EOF' || true
[Coredump]
Storage=none
ProcessSizeMax=0
EOF
fi

# --- login records and shell history ---------------------------------------
if ! skip logs; then
  hdr "login records and shell history (erased hourly)"
  if systemctl is-enabled rsyslog >/dev/null 2>&1; then
    run systemctl disable --now rsyslog >/dev/null 2>&1
    chg "disable rsyslog (stops auth.log, syslog, kern.log; the in-RAM journal still has them for an hour)"
  fi
  put /etc/harden/scrub-logs.sh 700 <<'SCRUB'
#!/bin/sh
# Erase on-disk login records and shell history. Run hourly by harden-scrub.timer.
for f in /var/log/auth.log /var/log/syslog /var/log/kern.log /var/log/wtmp /var/log/btmp /var/log/lastlog /var/log/faillog; do
  [ -f "$f" ] && : > "$f"
done
find /var/log -maxdepth 1 -type f \( -name 'auth.log.*' -o -name 'syslog.*' -o -name 'kern.log.*' -o -name 'wtmp.*' -o -name 'btmp.*' \) -exec shred -u {} + 2>/dev/null
for h in /root/.bash_history /home/*/.bash_history /root/.lesshst /home/*/.lesshst /root/.viminfo /home/*/.viminfo; do
  [ -f "$h" ] && : > "$h"
done
exit 0
SCRUB
  put /etc/profile.d/99-nohistory.sh 644 <<'HIST' || true
unset HISTFILE
HIST
  put /etc/systemd/system/harden-scrub.service 644 <<'UNIT2' && run systemctl daemon-reload
[Unit]
Description=Erase login records and shell history (deploy/harden.sh)
[Service]
Type=oneshot
ExecStart=/etc/harden/scrub-logs.sh
UNIT2
  put /etc/systemd/system/harden-scrub.timer 644 <<'TIMER' || true
[Unit]
Description=Hourly erase of login records
[Timer]
OnBootSec=5min
OnUnitActiveSec=1h
[Install]
WantedBy=timers.target
TIMER
  if (( APPLY )); then systemctl enable --now harden-scrub.timer >/dev/null 2>&1; /etc/harden/scrub-logs.sh; chg "scrub run once now"; fi
  note "this session's own login stays visible in 'who' and the journal until you log out and the hour passes"
fi

# --- swap ----------------------------------------------------------------
if ! skip swap; then
  hdr "swap"
  if [[ -n $(swapon --show --noheadings 2>/dev/null) ]]; then
    if [[ ${HARDEN_SWAPOFF:-} == 1 ]]; then
      if (( APPLY )); then
        mkdir -p "$BK/etc"; cp -a /etc/fstab "$BK/etc/fstab"
        swapoff -a; sed -i -E 's/^([^#].*[[:space:]]swap[[:space:]].*)$/#\1/' /etc/fstab
      fi
      chg "swap off and commented out of /etc/fstab"
    else note "swap is on: memory (and the in-RAM logs) can be paged to disk. Re-run with HARDEN_SWAPOFF=1 if you have spare RAM"; fi
  else ok "no swap"; fi
fi

# --- file permissions -------------------------------------------------------
hdr "permissions"
if [[ -d /opt/tecolote/data ]]; then
  if [[ $(stat -c %a /opt/tecolote/data) == 750 ]]; then ok "/opt/tecolote/data is 750"; else run chmod 750 /opt/tecolote/data; chg "chmod 750 /opt/tecolote/data"; fi
fi
if [[ -f /opt/tecolote/.env ]]; then
  if [[ $(stat -c %a /opt/tecolote/.env) =~ ^6[04]0$ ]]; then ok "/opt/tecolote/.env is not world-readable"; else run chmod 640 /opt/tecolote/.env; chg "chmod 640 /opt/tecolote/.env"; fi
fi

echo
if (( APPLY )); then echo "done. Originals are in $BK. Verify from another machine: nmap -Pn <server>"
else echo "audit only. Apply with: sudo $0 apply"; fi
