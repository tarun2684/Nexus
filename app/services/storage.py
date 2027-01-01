"""Cloudflare R2 object storage helpers (S3 API)."""

from functools import lru_cache

import boto3
from botocore.config import Config
from fastapi import HTTPException

from app.config import settings


@lru_cache(maxsize=1)
def r2_client():
    if not all(
        (settings.r2_endpoint_url, settings.r2_access_key_id, settings.r2_secret_access_key)
    ):
        raise HTTPException(status_code=503, detail="Photo storage is not configured")
    return boto3.client(
        "s3",
        endpoint_url=settings.r2_endpoint_url,
        aws_access_key_id=settings.r2_access_key_id,
        aws_secret_access_key=settings.r2_secret_access_key,
        region_name="auto",
        config=Config(signature_version="s3v4"),
    )


def presign_upload(key: str, content_type: str, size_bytes: int) -> str:
    return r2_client().generate_presigned_url(
        "put_object",
        Params={
            "Bucket": settings.r2_bucket,
            "Key": key,
            "ContentType": content_type,
            "ContentLength": size_bytes,
        },
        ExpiresIn=settings.presign_upload_ttl,
    )


def presign_read(key: str) -> str:
    return r2_client().generate_presigned_url(
        "get_object",
        Params={"Bucket": settings.r2_bucket, "Key": key},
        ExpiresIn=settings.presign_read_ttl,
    )


def inspect_object(key: str) -> dict:
    return r2_client().head_object(Bucket=settings.r2_bucket, Key=key)


def delete_object(key: str) -> None:
    r2_client().delete_object(Bucket=settings.r2_bucket, Key=key)
