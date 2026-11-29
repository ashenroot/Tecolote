import httpx

from tecolote.core.classify import classify, prefilter


def test_ice_storm_is_not_ice(cfg):
    assert not prefilter("Ice storm closes roads in north Georgia", "", cfg.keywords)


def test_raid_english(cfg):
    c = classify("ICE raid at Gwinnett worksite", "Agents detained workers", cfg.keywords)
    assert c.relevant and c.event_type == "raid" and c.confidence == 0.8


def test_spanish_checkpoint(cfg):
    c = classify("Reportan retén de inmigración en Coweta", "", cfg.keywords)
    assert c.relevant and c.event_type == "checkpoint"


def test_policy_news_rejected(cfg):
    c = classify("Judge rules on ICE detention lawsuit in Georgia", "", cfg.keywords)
    assert not c.relevant


def test_hedged_report_halved(cfg):
    c = classify("Unconfirmed ICE sighting near Norcross", "", cfg.keywords)
    assert c.relevant and c.event_type == "sighting" and c.confidence == 0.25


def test_llm_path_and_fallback(cfg):
    def ok(request):
        return httpx.Response(200, json={"content": [{"type": "text", "text":
            '{"relevant": true, "event_type": "arrest", "places": ["Dalton"], "confidence": 0.9}'}]})
    c = classify("ICE agents in Dalton", "", cfg.keywords, "k", "m",
                 httpx.Client(transport=httpx.MockTransport(ok)))
    assert c.event_type == "arrest" and c.places_text == "Dalton"

    def boom(request):
        return httpx.Response(500)
    c = classify("ICE raid in Dalton, Georgia", "", cfg.keywords, "k", "m",
                 httpx.Client(transport=httpx.MockTransport(boom)))
    assert c.relevant and c.event_type == "raid"   # rules fallback


def test_immigration_wording_without_ice(cfg):
    c = classify("Immigrants detained at Dalton poultry plant", "", cfg.keywords)
    assert c.relevant and c.event_type == "arrest"
    c = classify("Agentes de migración instalan punto de control en Gainesville", "", cfg.keywords)
    assert c.relevant and c.event_type == "checkpoint"


def test_immigration_policy_still_rejected(cfg):
    assert not classify("Judge blocks deportation policy for undocumented students", "", cfg.keywords).relevant


def test_spanish_past_tense_arrest(cfg):
    # Missed live on 2026-11-28 (Telemundo Atlanta).
    c = classify("Madre hispana de Marietta vive momentos de angustia cuando agentes de ICE la detuvieron",
                 "", cfg.keywords)
    assert c.relevant and c.event_type == "arrest"


def test_seen_on_camera_is_not_sighting(cfg):
    c = classify("Border Patrol Agent Seen on Camera Pocketing Shell Casing at Shooting Scene", "", cfg.keywords)
    assert not c.relevant
    c = classify("ICE agents seen at Buford Highway apartment complex", "", cfg.keywords)
    assert c.relevant and c.event_type == "sighting"
