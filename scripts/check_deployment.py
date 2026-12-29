"""Check rendered Compose configurations supplied by the Docker CLI in CI."""
import json
import sys


def validate(config, singlehost):
    services = config["services"]
    api, worker, dispatcher = (services[name] for name in ("api", "worker", "dispatcher"))
    assert not any(services[name].get("ports") for name in ("postgres", "redis", "worker", "dispatcher"))
    assert "app.dispatcher" in dispatcher["command"]
    clients = [api, worker, dispatcher]
    readers = [api, worker]
    if singlehost:
        assert not any(services[name].get("ports") for name in ("api", "migrate", "cleanup"))
        assert "app.retention" in services["cleanup"]["command"]
        assert api["depends_on"]["migrate"]["condition"] == "service_completed_successfully"
        assert api["environment"]["ALLOW_GUEST_UPLOADS"] == "false"
        clients.extend([services["cleanup"], services["migrate"]])
        readers.append(services["cleanup"])
    else:
        assert services["web"]["build"]["args"]["NEXT_PUBLIC_API_URL"]
        for name in ("api", "web"):
            assert services[name]["ports"] and all(p.get("host_ip") == "127.0.0.1" for p in services[name]["ports"])
    for key in ("DATABASE_URL", "CELERY_BROKER_URL", "CELERY_RESULT_BACKEND"):
        assert api["environment"][key] and all(c["environment"][key] == api["environment"][key] for c in clients), key

    assert api["environment"]["REDIS_URL"] == worker["environment"]["CELERY_BROKER_URL"], "progress Redis"

    result = api["environment"]["RESULT_DIR"]
    assert all(c["environment"]["RESULT_DIR"] == result for c in readers)
    for target in (result, "/tmp/uploads", "/tmp/guest"):
        mounts = [next(v for v in c["volumes"] if v["target"] == target) for c in readers]
        assert len({(v["type"], v["source"]) for v in mounts}) == 1, target
        assert not mounts[0].get("read_only")
        if target == result:
            assert not any(v.get("read_only") for v in mounts)


if __name__ == "__main__":
    if not __debug__:
        sys.exit("Checks require Python assertions")
    validate(json.load(sys.stdin), "--singlehost" in sys.argv)
