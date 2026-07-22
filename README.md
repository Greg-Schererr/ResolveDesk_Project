# ResolveDesk

ResolveDesk is a minimal help desk and support ticket management system created as a portfolio project.

It simulates an internal company tool used to register, prioritize, assign and track technical support requests. The project focuses on business rules, data organization, REST APIs and a clean responsive interface.

## Features

- Support ticket dashboard
- Ticket creation, editing and deletion
- Status workflow: Open, In Progress, Waiting, Resolved and Closed
- Priority levels: Low, Medium, High and Critical
- Assignment to support agents
- SLA due dates and overdue detection
- Ticket comments and internal updates
- Complete activity history
- Search and advanced filters
- CSV export
- Responsive interface
- Frontend and backend validation
- SQLite database with automatic seed data

## Technologies

- HTML5
- CSS3
- JavaScript
- Node.js
- Express
- SQLite
- REST API
- Git and GitHub

## Project structure

```text
resolvedesk/
├── data/
├── public/
│   ├── app.js
│   ├── index.html
│   └── styles.css
├── src/
│   ├── database.js
│   └── server.js
├── .gitignore
├── LICENSE
├── package.json
└── README.md
```

## Installation

### Requirements

- Node.js 18 or newer
- npm

### Run locally

```bash
git clone https://github.com/Greg-Scherer/resolvedesk.git
cd resolvedesk
npm install
npm run dev
```

Open:

```text
http://localhost:3000
```

## Main API routes

| Method | Route | Description |
|---|---|---|
| GET | `/api/dashboard` | Returns dashboard metrics and recent activity |
| GET | `/api/tickets` | Lists tickets with search and filters |
| GET | `/api/tickets/:id` | Returns one ticket with comments and history |
| POST | `/api/tickets` | Creates a new ticket |
| PUT | `/api/tickets/:id` | Updates an existing ticket |
| DELETE | `/api/tickets/:id` | Deletes a ticket |
| POST | `/api/tickets/:id/comments` | Adds a comment to a ticket |

## Business rules

- Critical tickets receive the shortest default SLA.
- Resolved and closed tickets are not counted as overdue.
- Every relevant ticket change creates an audit entry.
- The requester email is validated on both frontend and backend.
- Status, priority and assignment changes are stored in the activity history.

## Suggested future improvements

- Authentication and role-based permissions
- E-mail notifications
- File attachments
- Automated tests
- Pagination
- PostgreSQL support
- Docker configuration
- Deployment
- Dark mode
- English and Portuguese language options

## Author

**Grégori Scherer dos Santos**

- GitHub: [Greg-Scherer](https://github.com/Greg-Schererr)
- E-mail: gregori3schererr@gmail.com

## License

This project is licensed under the MIT License.
