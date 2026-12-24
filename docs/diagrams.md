# System models

The diagrams use Mermaid. GitHub renders the fenced blocks in this file. The [system architecture](architecture.md) shows deployment boundaries.

## Use cases

```mermaid
flowchart LR
  V[Visitor]
  O[Operator]
  A[Administrator]
  W[Worker]
  subgraph Nexus[WebOps Nexus]
    C1([Register and sign in])
    C2([Manage websites and projects])
    C3([Prove domain control])
    C4([Read health and compare periods])
    C5([Investigate and resolve incidents])
    C6([Schedule maintenance])
    C7([Ask for operational suggestions])
    C8([Export health reports])
    C9([Publish branded status])
    C10([View published availability])
    C11([Configure alerts and profile])
    C12([Manage user access])
    C13([Check due websites])
    C14([Reconcile incidents and alerts])
    C15([Read activity log])
  end
  V --> C1
  V --> C10
  O --> C1
  O --> C2
  C2 -. requires for deployed monitoring .-> C3
  O --> C4
  O --> C5
  O --> C6
  O --> C7
  O --> C8
  O --> C9
  O --> C11
  O --> C15
  A --> C12
  W --> C13
  C13 --> C14
```

## Class model

Service classes below represent TypeScript modules with exported functions. Entities correspond to Prisma models.

```mermaid
classDiagram
  class User {
    +String id
    +String email
    +Role role
    +Boolean disabled
  }
  class Session {
    +String digest
    +Date expires
  }
  class Site {
    +String url
    +String project
    +Int interval
    +Int threshold
    +State state
    +Boolean verified
  }
  class Check {
    +Date at
    +State state
    +Int code
    +Int ms
    +Int loadMs
  }
  class Incident {
    +String kind
    +Severity severity
    +Stage stage
    +Date started
    +Date ended
  }
  class Event {
    +Date at
    +String message
  }
  class StatusPage {
    +String slug
    +Boolean published
  }
  class Auth {
    +hashPassword()
    +signIn()
    +currentUser()
    +logout()
  }
  class Monitor {
    +tick()
    +checkSite()
    +classify()
    +findings()
    +record()
  }
  class Network {
    +normalize()
    +destination()
    +proof()
    +probe()
    +registrationExpiry()
  }
  class Analytics {
    +summarize()
    +series()
    +health()
    +risk()
  }
  User "1" *-- "*" Session
  User "1" *-- "*" Site
  Site "1" *-- "*" Check
  Site "1" *-- "*" Incident
  Incident "1" *-- "*" Event
  User "1" *-- "*" StatusPage
  StatusPage "*" -- "*" Site
  Auth ..> Session
  Monitor ..> Site
  Monitor ..> Network
  Monitor ..> Incident
  Analytics ..> Check
```

## Sequence A · Authentication

```mermaid
sequenceDiagram
  actor Operator
  participant UI as Browser
  participant API as Next.js API
  participant DB as PostgreSQL
  Operator->>UI: Submit email and password
  UI->>API: POST /api/login with JSON
  API->>API: Check origin, rate and input
  API->>DB: Read account by normalized email
  DB-->>API: Account or missing
  API->>API: Verify password and enabled flag
  alt Accepted
    API->>DB: Revoke old session, store new digest and activity
    API-->>UI: HttpOnly cookie
    UI->>API: GET /api/workspace
    API->>DB: Resolve session and owner, aggregate checks
    API-->>UI: Scoped snapshot
  else Rejected
    API-->>UI: Generic authentication error
  end
```

## Sequence B · Scheduled check and recovery

```mermaid
sequenceDiagram
  participant W as Worker
  participant D as Database
  participant N as DNS
  participant H as Authorized site
  participant M as Mail service
  W->>D: Claim eligible row with a new lease
  alt Lease acquired
    W->>N: Check TXT at deployment verification boundary
    W->>N: Resolve all destination addresses
    alt Public addresses and authorized
      W->>H: GET using pinned peer and original host
      H-->>W: Status, TLS and response stream or error
    else Lost ownership
      W->>D: Suspend verification and notify owner
    else Invalid destination
      W->>W: Record failure without HTTP connection
    end
    opt Measurement available
      W->>D: Confirm token and begin transaction
      W->>D: Insert check, schedule next, reconcile incidents and alerts
      D-->>W: Commit
      opt Verified email delivery enabled
        W->>M: Send eligible queued notification
        W->>D: Record delivery or retry time
      end
    end
  else Already claimed
    W->>W: Skip this target
  end
```

## Sequence C · Public status

```mermaid
sequenceDiagram
  actor Owner
  actor Visitor
  participant API
  participant DB
  Owner->>API: Save slug, color, selected sites and publication flag
  API->>DB: Verify each site belongs to the session owner
  API->>DB: Store page and membership
  Visitor->>API: GET /status/slug
  API->>DB: Query published page for enabled account
  alt Visible
    DB-->>API: Selected services and public fields
    API-->>Visitor: Status, active incidents, maintenance and uptime
  else Missing, disabled or unpublished
    API-->>Visitor: 404
  end
```

## Activity A · Website onboarding

```mermaid
flowchart TD
  A[Enter monitor configuration] --> B{Authorized and valid?}
  B -- No --> C[Reject with guidance]
  C --> A
  B -- Yes --> D[Resolve every address]
  D --> E{Only public peers?}
  E -- No --> C
  E -- Yes --> F[Create site]
  F --> G{Deployed mode?}
  G -- Yes --> H[Show TXT challenge]
  H --> I{Record verified?}
  I -- No --> H
  I -- Yes --> J[Enable checks]
  G -- Local --> J
  J --> K[Measure and show first result]
```

## Activity B · Incident lifecycle

```mermaid
flowchart TD
  A[Store a check] --> B{Issue present?}
  B -- Yes --> C{Maintenance active?}
  C -- Yes --> Z[Keep history and suppress new alerts]
  C -- No --> D{Active incident for this cause?}
  D -- No --> E[Open, append event and notify]
  D -- Yes --> F[Preserve active incident]
  E --> G[Operator investigates and adds notes]
  F --> G
  G --> H{Manual resolution?}
  H -- Yes --> I[Resolve and record end]
  H -- No --> J[Wait for next check]
  B -- No --> K{Prior issue verifiably cleared?}
  K -- Yes --> I
  K -- No --> J
  I --> J
  Z --> J
```

## Entity relationship diagram

```mermaid
erDiagram
  USER ||--o{ SESSION : authenticates
  USER ||--o{ SITE : owns
  USER ||--o{ ALERT : receives
  USER ||--o{ AUDIT : performs
  USER ||--o{ STATUS_PAGE : publishes
  SITE ||--o{ CHECK : records
  SITE ||--o{ INCIDENT : experiences
  SITE ||--o{ MAINTENANCE : schedules
  INCIDENT ||--o{ EVENT : contains
  SITE }o--o{ STATUS_PAGE : appears_on
  USER {
    text id PK
    text email UK
    text role
    boolean emailVerified
  }
  SESSION {
    text digest PK
    text userId FK
    timestamp expires
  }
  SITE {
    text id PK
    text userId FK
    text url
    int interval
    timestamp due
  }
  CHECK {
    bigint id PK
    text siteId FK
    timestamp at
    int ms
    int code
  }
  INCIDENT {
    text id PK
    text siteId FK
    text stage
    text kind
    timestamp started
  }
  EVENT {
    text id PK
    text incidentId FK
    text message
  }
  MAINTENANCE {
    text id PK
    text siteId FK
    timestamp start
    timestamp end
  }
  STATUS_PAGE {
    text id PK
    text userId FK
    text slug UK
  }
  ALERT {
    text id PK
    text userId FK
    text mail
  }
  AUDIT {
    text id PK
    text userId FK
    text action
  }
  RATE_LIMIT {
    text key PK
    int count
    timestamp reset
  }
```
