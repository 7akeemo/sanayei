# Diagrams — Sanayei (صنايعي) project

> All the diagrams are written in **Mermaid** (they render automatically on GitHub and in most
> Markdown editors). Source: the eleven MongoDB collections (Mongoose models
> in `server/models.ts`), the actual API endpoints and the actual request statuses. The ERD below
> draws nine of the eleven collections.

---

## 1. Entity Relationship Diagram (ERD)

Built from nine of the eleven actual MongoDB collections with their real keys — `homeProfiles` and
`quotes` are not drawn.

```mermaid
erDiagram
    USERS ||--o| CRAFTSMEN : "craftsmanId (1:1 for the craftsman)"
    USERS ||--o{ REQUESTS : "customerId (1:N)"
    USERS ||--o{ NOTIFICATIONS : "userId (1:N)"
    USERS ||--o{ COMPLAINTS : "customerId (1:N)"
    CRAFTSMEN ||--o{ REQUESTS : "craftsmanId (1:N)"
    CRAFTSMEN ||--o{ REVIEWS : "craftsmanId (1:N)"
    REQUESTS ||--o{ REVIEWS : "requestId (1:1 in practice)"
    REQUESTS ||--o{ MESSAGES : "requestId (1:N)"
    REQUESTS ||--o{ COMPLAINTS : "requestId (1:N)"
    REQUESTS ||--o{ NOTIFICATIONS : "requestId (1:N)"
    COUPONS ||--o{ REQUESTS : "couponCode (1:N)"

    USERS {
        string id PK
        string name
        string phone UK
        string email UK
        string passwordHash
        string role "client | craftsman | admin | super_admin"
        string craftsmanId FK
        boolean emailVerified
        string permissions "verify, users, requests, chats"
        boolean banned
        string banReason
        datetime bannedAt
        string bannedBy
        string area
        string favorites "craftsmanIds[]"
        boolean isSeed
        datetime createdAt
    }
    CRAFTSMEN {
        string id PK
        string name
        string trade
        string area
        string phone
        int experienceYears
        string bio
        boolean available
        boolean verified
        string verificationStatus "none | pending | approved | rejected"
        string idFront "path /uploads"
        string idBack "path /uploads"
        string selfie "path /uploads"
        string portfolio "urls[]"
        object schedule "days, from, to"
        string photo
        datetime createdAt
        boolean isSeed
    }
    REQUESTS {
        string id PK
        string customerId FK
        string customerName
        string customerPhone
        string trade
        string area
        string address
        string description
        string craftsmanId FK
        string status "new | accepted | in_progress | done | cancelled | rejected"
        float price
        string paymentMethod "cash | vodafone | card | null"
        string paymentStatus "unpaid | paid | released"
        string couponCode FK
        float discount
        float commission
        float payout
        date preferredDate
        string preferredTime
        boolean urgent
        object clientRating "rating, comment | null"
        datetime completedAt
        datetime warrantyUntil
        datetime createdAt
        string rejectedBy "craftsmanIds[]"
        boolean isSeed
    }
    REVIEWS {
        string id PK
        string requestId FK
        string craftsmanId FK
        string customerName
        int rating "1-5"
        string comment
        datetime createdAt
    }
    MESSAGES {
        string id PK
        string requestId FK
        string senderId FK
        string senderRole "client | craftsman"
        string text
        datetime createdAt
    }
    COMPLAINTS {
        string id PK
        string requestId FK
        string customerId FK
        string customerName
        string text
        string status "open | resolved"
        datetime createdAt
    }
    NOTIFICATIONS {
        string id PK
        string userId FK
        string type "new_request, accepted, started, done, verified, verification_rejected, new_message, payment_received"
        string requestId FK
        boolean read
        datetime createdAt
    }
    COUPONS {
        string id PK
        string code UK
        float percent
        boolean active
        datetime createdAt
    }
    SUPPORT {
        string id PK
        string name
        string contact
        string message
        string status "open | resolved"
        datetime createdAt
    }
```

### Notes on the ERD

- `USERS.craftsmanId` links the craftsman's account to their profile in `CRAFTSMEN` (a 1:1 relationship).
- `REQUESTS` is the central table: it is linked to the client, the craftsman and the coupon, and linked to it are
  the ratings, messages, complaints and notifications.
- In practice the rating is 1:1 with the request (one rating per `requestId` — the server rejects duplicates).
- `NOTIFICATIONS.requestId` can be `null` for notifications that are not tied to a request
  (such as `verified`).
- The ERD draws 9 of the 11 collections: `homeProfiles` (the client's home appliances and maintenance
  reminders) and `quotes` (the price quotes on a request) have no entity in the diagram.

---

## 2. Data Flow Diagram (DFD)

### 2.1 Level zero — the Context Diagram

```mermaid
flowchart LR
    subgraph Actors
        G[Visitor]
        C[Client]
        W[Craftsman]
        A[Admin]
        E[Email service SMTP]
    end
    S((Sanayei System))
    G -->|browsing the directory and the FAQ| S
    S -->|the craftsman list and the FAQ| G
    C -->|sign up / login, booking, payment, rating, complaint, messages| S
    S -->|request status, receipt, notifications, chat| C
    W -->|sign up, identity verification, accept with a price, start, finish, messages| S
    S -->|new requests, income, notifications| W
    A -->|verification review, user management, coupons, complaint resolution| S
    S -->|reports, verification and complaint lists| A
    S -->|sending the OTP| E
    E -->|send confirmation| S
```

### 2.2 Level 1 DFD

```mermaid
flowchart LR
    C[Client] -->|registration data| P1[1.0 Account management<br/>Auth & OTP]
    P1 -->|new account| D1[(D1: users)]
    D1 -->|user data| P1
    P1 -->|OTP code| E[Email service SMTP]

    C -->|search and filtering| P2[2.0 Craftsman directory]
    G[Visitor] -->|browsing| P2
    P2 -->|read| D2[(D2: craftsmen)]
    D2 -->|craftsmen + rating| P2
    P2 -->|craftsman list| C

    C -->|booking data| P3[3.0 Request management]
    W[Craftsman] -->|accept with a price / start / finish| P3
    P3 -->|save request| D3[(D3: requests)]
    D3 -->|requests| P3
    P3 -->|notification| P6[6.0 Notifications]

    C -->|payment + coupon| P4[4.0 Payment and commission]
    P4 -->|coupon validation| D8[(D8: coupons)]
    P4 -->|update payment| D3
    P4 -->|receipt| C

    C -->|messages / rating / complaint| P5[5.0 Communication and trust]
    W -->|messages / rating the client| P5
    P5 -->|save| D4[(D4: messages)]
    P5 -->|save| D5[(D5: reviews)]
    P5 -->|save| D6[(D6: complaints)]
    P5 -->|new message notification| P6

    W -->|card + selfie| P7[7.0 Identity verification]
    P7 -->|documents| D2
    P7 -->|verification request| A[Admin]
    A -->|accept / reject| P7
    P7 -->|verification result| P6

    A -->|management and reports| P8[8.0 Admin panel]
    P8 -->|read/write| D1
    P8 -->|read/write| D2
    P8 -->|read| D3
    P8 -->|read/write| D6
    P8 -->|read/write| D8
    P8 -->|read/write| D9[(D9: support)]
    P8 -->|reports| A

    P6 -->|save notification| D7[(D7: notifications)]
    D7 -->|notifications| P6
    P6 -->|notifications| C
    P6 -->|notifications| W
```

---

## 3. Use Case Diagram

```mermaid
flowchart LR
    subgraph System["Sanayei system"]
        UC1((Browse the directory and the FAQ))
        UC2((Sign up and confirm the OTP))
        UC3((Login / password reset))
        UC4((Search, filter and sort))
        UC5((Add to favourites))
        UC6((Book a craftsman))
        UC7((Payment + coupon))
        UC8((Follow the request + chat))
        UC9((Rate the craftsman))
        UC10((Complaint inside the warranty))
        UC11((Upload identity verification))
        UC12((Accept the request with a price))
        UC13((Start and finish the job))
        UC14((Rate the client))
        UC15((Manage the profile, availability and gallery))
        UC16((Review identity verification))
        UC17((Manage users and craftsmen))
        UC18((Manage requests and complaints))
        UC19((Manage coupons))
        UC20((View reports))
        UC21((Manage admins and permissions))
    end
    G[Visitor] --- UC1
    G --- UC2
    G --- UC3
    G --- UC4
    C[Client] --- UC4
    C --- UC5
    C --- UC6
    C --- UC7
    C --- UC8
    C --- UC9
    C --- UC10
    W[Craftsman] --- UC8
    W --- UC11
    W --- UC12
    W --- UC13
    W --- UC14
    W --- UC15
    A[Admin] --- UC16
    A --- UC17
    A --- UC18
    A --- UC19
    A --- UC20
    SA[Super admin] --- UC16
    SA --- UC17
    SA --- UC18
    SA --- UC19
    SA --- UC20
    SA --- UC21
```

> **Note:** the super admin inherits all the admin use cases + managing admins (UC21)
> — which is exclusive to them.

---

## 4. Sequence Diagram — the full booking and payment scenario

```mermaid
sequenceDiagram
    participant C as Client
    participant FE as React front end
    participant API as Express server
    participant DB as MongoDB
    participant W as Craftsman
    participant ADM as Admin

    Note over C,ADM: 1) Booking
    C->>FE: fills in the booking form (trade, description, area)
    FE->>API: POST /api/requests
    API->>DB: check: the craftsman exists and available=true
    API->>DB: save the request (status=new)
    API->>DB: new_request notification for the craftsman
    API-->>FE: the request (status: new)

    Note over C,ADM: 2) Accepting with a price
    W->>FE: opens the worker dashboard and accepts at a price of 300
    FE->>API: PATCH /api/requests/:id {status: accepted, price: 300}
    API->>DB: check: the transition new→accepted is allowed and price>0
    API->>DB: update the request (accepted, price=300)
    API->>DB: accepted notification for the client
    API-->>FE: the updated request

    Note over C,ADM: 3) Payment (the client)
    C->>FE: pays (payment method + optional coupon)
    FE->>API: POST /api/requests/:id/pay {paymentMethod, couponCode}
    API->>DB: check: status=accepted and paymentStatus=unpaid
    API->>DB: validate the coupon (active) → percent
    API->>API: discount = price×percent%<br/>total = price−discount<br/>commission = total×10%<br/>payout = total×90%
    API->>DB: save (paymentStatus=paid)
    API->>DB: payment_received notification for the craftsman
    API-->>FE: the request + payment details

    Note over C,ADM: 4) Chat and starting
    C->>FE: a message to the craftsman
    FE->>API: POST /api/requests/:id/messages
    API->>DB: save the message + new_message notification
    W->>FE: "I started the work"
    FE->>API: PATCH /api/requests/:id {status: in_progress}
    API->>DB: update + started notification

    Note over C,ADM: 5) Completion and releasing the amount
    W->>FE: "I finished the job"
    FE->>API: PATCH /api/requests/:id {status: done}
    API->>DB: completedAt + warrantyUntil (+7 days)
    API->>DB: paymentStatus: paid → released
    API->>DB: done notification for the client
    API-->>FE: the request (done)

    Note over C,ADM: 6) Rating and receipt
    C->>FE: rates with stars and prints the receipt
    FE->>API: POST /api/reviews {rating, comment}
    API->>DB: check: the request is done and there is no earlier rating
    API->>DB: save the rating
    FE->>C: the receipt (amount, discount, commission, payout)
```

---

## 5. State Diagram — request states

```mermaid
stateDiagram-v2
    [*] --> new : POST /api/requests
    new --> accepted : the craftsman accepts at a price (price > 0)
    new --> rejected : the craftsman rejects
    new --> cancelled : the client cancels
    accepted --> in_progress : the craftsman starts the work
    accepted --> cancelled : the client cancels
    in_progress --> done : the craftsman finishes the work
    done --> [*]

    state accepted {
        [*] --> unpaid : paymentStatus = unpaid
        unpaid --> paid : POST /api/requests/:id/pay
    }
    state done {
        [*] --> released : the amount is released to the craftsman<br/>paymentStatus = released
        released --> warranty : 7-day warranty<br/>(warrantyUntil = completedAt + 7d)
        warranty --> [*] : the warranty ends
    }
    rejected --> [*]
    cancelled --> [*]
```

### Transition rules (from `PATCH /api/requests/:id`)

| From | To | Condition |
|---|---|---|
| `new` | `accepted` | `price > 0` and `craftsmanId` is present |
| `new` | `rejected` / `cancelled` | no conditions |
| `accepted` | `in_progress` | no conditions |
| `accepted` | `cancelled` | no conditions |
| `in_progress` | `done` | records `completedAt` and `warrantyUntil` (+7 days), and if `paymentStatus = paid` then it becomes `released` |
| any other transition | — | rejected with a 400 error |

---

## 6. Class Diagram — the main entities

```mermaid
classDiagram
    class User {
        +string id
        +string name
        +string phone
        +string email
        +string passwordHash
        +string role
        +string craftsmanId
        +boolean emailVerified
        +string[] permissions
        +string area
        +string[] favorites
        +datetime createdAt
        +register()
        +login()
        +verifyOtp()
        +addFavorite()
    }
    class Craftsman {
        +string id
        +string name
        +string trade
        +string area
        +string phone
        +int experienceYears
        +string bio
        +boolean available
        +boolean verified
        +string verificationStatus
        +string idFront
        +string idBack
        +string selfie
        +string[] portfolio
        +object schedule
        +datetime createdAt
        +getRating()
        +getCompletedJobs()
        +submitVerification()
    }
    class Request {
        +string id
        +string customerId
        +string trade
        +string area
        +string description
        +string craftsmanId
        +string status
        +float price
        +string paymentMethod
        +string paymentStatus
        +string couponCode
        +float discount
        +float commission
        +float payout
        +boolean urgent
        +datetime completedAt
        +datetime warrantyUntil
        +datetime createdAt
        +accept(price)
        +pay(method, coupon)
        +start()
        +complete()
        +cancel()
    }
    class Review {
        +string id
        +string requestId
        +string craftsmanId
        +string customerName
        +int rating
        +string comment
        +datetime createdAt
    }
    class Message {
        +string id
        +string requestId
        +string senderId
        +string senderRole
        +string text
        +datetime createdAt
    }
    class Complaint {
        +string id
        +string requestId
        +string customerId
        +string text
        +string status
        +datetime createdAt
        +resolve()
    }
    class Notification {
        +string id
        +string userId
        +string type
        +string requestId
        +boolean read
        +datetime createdAt
        +markRead()
    }
    class Coupon {
        +string id
        +string code
        +float percent
        +boolean active
        +datetime createdAt
        +validate()
    }
    class SupportTicket {
        +string id
        +string name
        +string contact
        +string message
        +string status
        +datetime createdAt
        +resolve()
    }

    User "1" -- "0..1" Craftsman : craftsmanId
    User "1" -- "0..*" Request : customerId
    Craftsman "1" -- "0..*" Request : craftsmanId
    Request "1" -- "0..1" Review : requestId
    Request "1" -- "0..*" Message : requestId
    Request "1" -- "0..*" Complaint : requestId
    Request "1" -- "0..*" Notification : requestId
    Coupon "1" -- "0..*" Request : couponCode
    User "1" -- "0..*" Notification : userId
    User "1" -- "0..*" Complaint : customerId
```

> **Note:** the "classes" here are the data entities in the MongoDB collections — the methods
> written in the diagram are the logical operations corresponding to the API endpoints
> (for example `Request.pay()` ← `POST /api/requests/:id/pay`).
