---
layout: home

hero:
  name: Docker Backup Manager
  text: Backup & restore Docker with ease
  tagline: A modern, cross-platform desktop app for backing up Docker images and volumes
  image:
    src: /logo.svg
    alt: Docker Backup Manager
  actions:
    - theme: brand
      text: Get Started
      link: /getting-started
    - theme: alt
      text: View on GitHub
      link: https://github.com/Mahdi-Abedi/docker-backup-manager
    - theme: alt
      text: Download
      link: https://github.com/Mahdi-Abedi/docker-backup-manager/releases

features:
  - icon: 💾
    title: Save & Restore
    details: Save all or selected images to .tar / .tar.gz / .tar.zst. Parallel save, incremental mode, smart skipping, and drag & drop on window.
  - icon: 🔐
    title: AES-256 Encryption
    details: Password-protect backups with strong AES-256-GCM encryption. Cancel any operation mid-run.
  - icon: 🐋
    title: Local Registry
    details: Start/stop a local Docker registry, push/pull/delete images with one click, and use it as an incremental backup backend.
  - icon: 💽
    title: Volume Management
    details: Create, delete, backup, and restore Docker volumes. Auto-detects containers before restore.
  - icon: 📸
    title: Snapshots & Timeline
    details: Preserve the entire backup state, browse history by date, and roll back to any point.
  - icon: 📊
    title: Dashboard & Insights
    details: Image/backup stats, disk usage, health report, size history chart, size anomaly detection, and disk forecast.
  - icon: 🔒
    title: Verified Backups
    details: SHA256 checksums, real blob-by-blob validation, and an integrity chain across manifest entries.
  - icon: ⏰
    title: Smart Auto Backup
    details: Interval or cron scheduling with named profiles. Battery-aware. Auto-backup after pull.
  - icon: 📦
    title: Portable & Report
    details: One-folder portable backup for USB drives. Migration packages. HTML/Markdown reports.
  - icon: 🐳
    title: Docker Auto-Start
    details: Start Docker Desktop from the offline banner. Mid-operation health checks pause cleanly if daemon stops.
  - icon: 🌐
    title: 3 Languages
    details: English, فارسی (RTL), and 中文 — with automatic RTL/LTR switching.
---