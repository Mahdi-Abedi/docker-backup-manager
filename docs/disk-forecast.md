# Disk Forecast

Predict when your disk will fill up based on backup growth rate.

## How it Works

The forecast uses a simple linear regression on the last 7 days of size history:

- Calculates daily growth rate (MB/day)
- Estimates days until reaching the configured threshold (default: 5000 MB)

## Configuration

Go to **Settings → Storage → Disk warning threshold (MB)** to set the limit.

## Dashboard Integration

When the forecast indicates fewer than 7 days remaining, a warning banner appears
and cleanup is recommended.