"""Upload data.json to a Cloudflare R2 bucket (S3-compatible API).

The page is static and hosted on Cloudflare Pages; it reads data.json from the
bucket's public URL. This is the only thing that leaves the server.
"""
from __future__ import annotations

import logging
from pathlib import Path

from ..settings import Settings

log = logging.getLogger(__name__)


def make_client(s: Settings):
    import boto3
    from botocore.config import Config as BotoConfig
    return boto3.client(
        "s3",
        endpoint_url=f"https://{s.r2_account_id}.r2.cloudflarestorage.com",
        aws_access_key_id=s.r2_access_key_id,
        aws_secret_access_key=s.r2_secret_access_key,
        region_name="auto",
        config=BotoConfig(retries={"max_attempts": 3}, request_checksum_calculation="when_required",
                          response_checksum_validation="when_required"),
    )


def upload(s: Settings, path: Path, key: str = "data.json", client=None) -> None:
    client = client or make_client(s)
    client.put_object(
        Bucket=s.r2_bucket, Key=key, Body=path.read_bytes(),
        ContentType="application/json",
        CacheControl="public, max-age=30",
    )
    log.info("uploaded %s to r2://%s/%s", path.name, s.r2_bucket, key)
