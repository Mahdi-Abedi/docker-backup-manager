# Container Snapshots

Capture all containers' config, env, ports, and volumes in one bundle.

## What is a Container Snapshot?

A container snapshot saves the complete state of all Docker containers on your system:

- Container configuration (image, command, entrypoint, restart policy)
- Environment variables
- Port mappings
- Volume mounts
- Container logs

## Creating a Snapshot

1. Go to **Sidebar → Container Snapshots**
2. Click **Create Snapshot**
3. Enter an optional name (or leave empty for timestamp)
4. The snapshot is saved in `~/DockerBackupManager/container_snapshots/`

## Restoring a Snapshot

```bash
# Manual restore example
docker run -d --name my_container \
--env-file snapshot/env.list \
-p 8080:80 \
-v my_volume:/data \
my_image:latest
```

## File Format

Each snapshot creates a folder with:

- `<container>.inspect.json` — full `docker inspect` output
- `<container>.logs.txt` — container logs
- `images.txt` — list of images used