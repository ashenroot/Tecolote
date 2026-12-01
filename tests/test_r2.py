from tecolote.publish import r2
from tecolote.publish.build_json import publish
from tecolote.settings import Settings

from .conftest import NOW


class FakeS3:
    def __init__(self, fail=False):
        self.calls, self.fail = [], fail

    def put_object(self, **kw):
        if self.fail:
            raise RuntimeError("r2 down")
        self.calls.append(kw)


def settings():
    base = Settings.from_env()
    return Settings(**{**base.__dict__, "r2_account_id": "a", "r2_bucket": "b",
                       "r2_access_key_id": "k", "r2_secret_access_key": "s"})


def test_r2_enabled_flag():
    assert settings().r2_enabled and not Settings.from_env().r2_enabled


def test_publish_uploads_data_json(cfg, store, tmp_path):
    fake = FakeS3()
    s = settings()
    publish(cfg, store, tmp_path, NOW, uploader=lambda p: r2.upload(s, p, client=fake))
    call = fake.calls[0]
    assert call["Bucket"] == "b" and call["Key"] == "data.json"
    assert call["ContentType"] == "application/json" and b"generated_at" in call["Body"]


def test_upload_failure_still_records_alerts_then_raises(cfg, store, tmp_path):
    import pytest
    s = settings()
    with pytest.raises(RuntimeError):
        publish(cfg, store, tmp_path, NOW, uploader=lambda p: r2.upload(s, p, client=FakeS3(fail=True)))
    assert (tmp_path / "data.json").exists()
