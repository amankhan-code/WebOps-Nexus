# Interface wireframes

[Desktop screenshot](overview.png) · [Mobile screenshot](mobile.png). Both show labeled sample data. The outlines below describe the information hierarchy and primary actions.

## Entry and account access

```text
+---------------------------------------------------------------+
| WebOps Nexus                              Log in  Get started |
|                      Website operations                       |
|              Know when your websites need you.                |
|             [Create account] [Open workspace]                 |
|      Availability       Certificate expiry       Incidents    |
+---------------------------------------------------------------+
           +----------------------+  +----------------------+
           | Welcome back         |  | Create your account  |
           | Email                |  | Name, email          |
           | Password             |  | Password             |
           | [Log in]             |  | [Create account]     |
           +----------------------+  +----------------------+
```

## Operator workspace

```text
+----------------+---------------------------------------------------------+
| WebOps Nexus   | Collapse  Workspace > Overview    [Search Ctrl K] Sun ! |
|                +---------------------------------------------------------+
| WORKSPACE      | Overview  [Demo data]            [Period] [+ Add site] |
| > Overview     | +------------+-------------+-------------+------------+ |
|   Websites     | | Websites   | Uptime      | Response    | Incidents  | |
|   Uptime       | | n    trend | %     trend | ms    trend | n    trend | |
|   Performance  | +------------+-------------+-------------+------------+ |
|   Security     | +---------------------------------+-------------------+ |
|   Incidents    | | Response time       [All sites] | Infrastructure    | |
|                | | Load and response series        |     score         | |
| OPERATIONS     | | Interactive time plot           | Online / Slow /   | |
|   AI Assistant | |                                 | Offline counts    | |
|   Reports      | +---------------------------------+-------------------+ |
|   Status pages | | Website monitors                          View all  | |
|   Alerts       | | Name | State | Uptime | ms | History | Last check  | |
|                | +-----------------------------------------------------+ |
|   Settings     | | Recent incidents                          View all  | |
|   Account      | +-----------------------------------------------------+ |
+----------------+---------------------------------------------------------+
```

## Monitor and triage flows

```text
Websites
  [Search] [Project] [State]                        [+ Add website]
  Website rows > detail                            Configuration dialog
    URL, project, state                              Name / URL / project
    [Check now] [Edit] [Pause] [Remove]              Interval / threshold
    TXT verification if required                     [ ] Permission
    Uptime / response / load / score                 [Cancel] [Save]
    Chart > Security > Maintenance > Timeline > Latest checks

Incidents
  [Stage]                                       [Schedule maintenance]
  Severity / summary / date / stage > Timeline       Site / title
                                    Dated events     Start / end
                                    [Stage]          [Schedule]
                                    [Private note]
                                    [Save]
```

## Other screens

| Screen | Reading order and interactions |
| --- | --- |
| Uptime | Time range, site selector, availability history, table, report link |
| Performance | Response and document plot, per-site timing and score, optimization advice |
| Security | Site, known expiry dates, risk. Expand to inspect six headers and recommendations. |
| Notifications | Unread filter, mark all, severity and time, email state and individual read control |
| Assistant | Site scope, prompt choices, question, observations and separately labeled suggestions |
| Reports | Rolling range or custom UTC dates, download buttons, comparison table and incident list |
| Status pages | List of drafts and published pages. Form for title, slug, color, sites and publication. |
| Public status | Brand, time, 30-day uptime per service, active incidents and scheduled windows |
| Settings | Optional email confirmation, profile, alert preferences, password and activity |
| Administration | User name, role, site count, access state and controls for another account |

## Phone layout

```text
+------------------------------------+
| Menu   Overview     Search  Sun  ! |
| Overview   [Demo data]             |
| [Period]             [+ Add site]  |
| [Websites]    [Uptime]             |
| [Response]    [Incidents]          |
| Response time          [Website]   |
| Load and response plot             |
| Health gauge      State counts     |
| Website monitors         View all  |
| Scrollable data table              |
| Recent incidents                   |
+------------------------------------+
```

At 880px and below the sidebar becomes an overlay drawer. The metric grid becomes two columns below 1101px. Tables scroll within their panels. Dialogs scroll vertically and return focus on dismissal. Keyboard search accepts Enter on the first match. Visible state labels accompany color indicators.
