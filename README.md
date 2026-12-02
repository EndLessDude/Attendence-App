# ClubTrack — Configurable Club Attendance Prototype

A React/Vite application for managing one club's members, teams, roles, meetings, attendance periods, and attendance reports.

## Run locally

1. Install Node.js (LTS): https://nodejs.org/
2. Extract the project ZIP.
3. Open a terminal in the project folder.
4. Run `npm install`.
5. Run `npm run dev`.
6. Open the localhost URL printed by Vite 

## Start with a blank club

The app starts with no seeded members, teams, roles, meetings, or periods. Create the club structure that applies to your organization.

## Current administrator workflows

- Create, edit, and delete members.
- Assign each member to multiple configurable teams and roles.
- Create teams and define each team's roles and sub-roles.
- Rename and delete teams, roles, and sub-roles.
- Create, rename, and delete custom attendance periods.
- Create, edit, and delete meetings.
- Choose required team/role combinations for each meeting.
- Scan or manually enter a member's six-digit ID to sign in/out.
- Review attendance by meeting and filter reports by period.

Deleting a team or role also removes its related assignments and meeting requirements. Deleting a period leaves its meetings intact but unassigned. Deleting a meeting deletes its attendance records.

## Barcode scanner

Most USB barcode scanners behave like keyboards. Focus the attendance ID field and scan the member's six-digit ID. Configure the scanner to append Enter if you want each scan to submit automatically.

## Important: this is not production-ready yet

This iteration removes demo records and makes club structures configurable, but it is still a frontend prototype. It stores data in browser local storage, has no real administrator authentication, no server-side authorization, and no shared database. Browser local storage is not appropriate for real student records or multi-admin deployments.

Before using it with real members, the next milestone is to add:
- A backend API (for example, Node.js + Express).
- PostgreSQL/Neon persistence and database migrations.
- Secure administrator sign-in and server-enforced permissions.
- Audit history for edits and attendance corrections.
- Validation and transaction handling for attendance changes.
- Backups, deployment configuration, and privacy/security review.

Use synthetic data only until those pieces are implemented.
