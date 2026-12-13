# Private data backup and migration verification

Use Node.js 24.13+ and keep every backup outside source control and shared folders. Backups contain account/password hashes, sessions, messages, audience information and private uploads. Restrict the backup directory with your operating system's account permissions; file mode flags alone do not establish Windows ACL protection. The scripts print only aggregate table/file counts and preservation booleans, never private rows or upload names.

## Consistent backup

Choose an existing private directory and a new absolute destination filename. From the project root:

```powershell
node scripts/backup-data.mjs --source-data "D:\Dokumente\Projekte\HWC\hello-world-chat\data" --destination "D:\PrivateBackups\HWC\before-redesign.sqlite"
```

The command opens the source database read-only, awaits Node's native SQLite backup API, checks the resulting snapshot, copies the current flat immutable upload store, and writes a private aggregate manifest. The native API includes committed WAL content and supports a live source connection; copying only the main SQLite file would not provide that assurance. See the [Node.js SQLite backup documentation](https://nodejs.org/download/release/v24.13.0/docs/api/sqlite.html#sqlitebackupsource-db-path-options).

Successful output is `{ok:true,...}` with exit code 0. Three sibling artifacts are created:

- `before-redesign.sqlite`: consistent database snapshot.
- `before-redesign.sqlite.uploads/`: copied private uploads with unchanged filenames.
- `before-redesign.sqlite.manifest.json`: completion marker containing table counts, column names and aggregate SHA-256 hashes of sorted identity sets/old row values/files. It contains no plaintext record values or upload filenames.

Existing artifacts are never overwritten. On failure, an incomplete destination may remain without its manifest; keep it for review and use a new destination name. Never treat a missing completion marker as a successful scripted backup. Uploads are immutable in this development app, so a live backup can capture their existing bytes; files created after the database snapshot may be extra unreferenced files. Any file that changes while copying fails the operation. Schedule a brief maintenance window when an exact coordinated application/files snapshot is required.

## Verify preservation after additive migration

Make a disposable copy first, apply the upgrade to it, and run:

```powershell
node scripts/verify-preservation.mjs --baseline "D:\PrivateBackups\HWC\before-redesign.sqlite" --current "D:\Dokumente\Projekte\HWC\hello-world-chat\data\hwc.sqlite"
```

Both connections are read-only. The verifier compares every baseline table, primary-key identity and original column value, while allowing added columns, tables and rows. It checks copied upload bytes too. Its JSON reports counts and pass/fail flags without printing IDs, emails, messages, password hashes or filenames. Exit code 1 means at least one preservation check or integrity check failed. Do not proceed based on matching counts alone: changed identities or old values also fail.

The upload paths default to `<baseline>.uploads` and the current database's sibling `uploads/`. Override them with absolute `--baseline-uploads` and `--current-uploads` arguments for disposable migration copies. Verification without a manifest is possible for an independently created baseline but returns `manifestVerified:null`; preserve that baseline's provenance separately.

Compare immediately after migration, before interactive logins or writes. Normal operations such as session expiration cleanup, message edits, role updates and connection removal intentionally change old records and can fail a later comparison. A live verification connection sees a consistent read snapshot, but independent connections can legitimately observe different moments if users continue writing. Use a quiet maintenance window for the final migration check. Retain the aggregate report privately with the backup.

## Manual restore fallback

No script automates a destructive restore. If migration or validation fails:

1. Identify the exact HWC process by its executable, project path and configured data directory. Coordinate a normal shutdown and confirm its database connections are closed; do not stop unrelated Node processes.
2. Preserve the failed upgraded data directory, including any WAL/SHM files and uploads, in a separate private recovery location. Preserve the matching application source/version too.
3. Validate the backup and its manifest in a disposable directory. Retain the untouched original backup. A restore needs the database **and** its matching upload directory.
4. Prepare a new empty data directory containing a copy of the backup as `hwc.sqlite` and its `.uploads` contents as `uploads/`. Do not combine the restored database with WAL/SHM files from another database generation.
5. Point the matching prior application version's `HWC_DATA_DIR` at that prepared directory. Start it only after checking that its configured port and data directory are correct. Confirm expected account/content counts and protected media access locally.
6. Keep the failed migration and original backup until the restored service and a fresh backup have been verified. Review the cause before retrying an upgrade.

Rollback can discard writes created after the backup. That is why the failed upgraded directory is retained for recovery and why any restoration of the live service requires an explicit, reviewed decision. These local scripts are migration safeguards, not a production backup, retention or disaster-recovery service.
