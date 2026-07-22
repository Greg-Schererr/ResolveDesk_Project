const fs = require("fs");
const path = require("path");
const Database = require("better-sqlite3");

const dataDirectory = path.join(__dirname, "..", "data");
fs.mkdirSync(dataDirectory, { recursive: true });

const db = new Database(path.join(dataDirectory, "resolvedesk.db"));

db.pragma("foreign_keys = ON");
db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS tickets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    requester_name TEXT NOT NULL,
    requester_email TEXT NOT NULL,
    department TEXT NOT NULL,
    category TEXT NOT NULL,
    priority TEXT NOT NULL CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
    status TEXT NOT NULL DEFAULT 'OPEN'
      CHECK (status IN ('OPEN', 'IN_PROGRESS', 'WAITING', 'RESOLVED', 'CLOSED')),
    assignee TEXT,
    due_at TEXT NOT NULL,
    resolved_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_id INTEGER NOT NULL,
    author TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_id INTEGER NOT NULL,
    action TEXT NOT NULL,
    details TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status);
  CREATE INDEX IF NOT EXISTS idx_tickets_priority ON tickets(priority);
  CREATE INDEX IF NOT EXISTS idx_tickets_due_at ON tickets(due_at);
  CREATE INDEX IF NOT EXISTS idx_comments_ticket_id ON comments(ticket_id);
  CREATE INDEX IF NOT EXISTS idx_audit_ticket_id ON audit_logs(ticket_id);
`);

function dateAfterHours(hours) {
  return new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
}

const ticketCount = db.prepare("SELECT COUNT(*) AS total FROM tickets").get().total;

if (ticketCount === 0) {
  const insertTicket = db.prepare(`
    INSERT INTO tickets (
      title,
      description,
      requester_name,
      requester_email,
      department,
      category,
      priority,
      status,
      assignee,
      due_at,
      resolved_at
    )
    VALUES (
      @title,
      @description,
      @requesterName,
      @requesterEmail,
      @department,
      @category,
      @priority,
      @status,
      @assignee,
      @dueAt,
      @resolvedAt
    )
  `);

  const insertComment = db.prepare(`
    INSERT INTO comments (ticket_id, author, content)
    VALUES (?, ?, ?)
  `);

  const insertAudit = db.prepare(`
    INSERT INTO audit_logs (ticket_id, action, details)
    VALUES (?, ?, ?)
  `);

  const seedTickets = [
    {
      title: "Unable to access the finance portal",
      description: "The user receives an authentication error after entering valid credentials.",
      requesterName: "Marina Costa",
      requesterEmail: "marina.costa@example.com",
      department: "Finance",
      category: "Access",
      priority: "HIGH",
      status: "IN_PROGRESS",
      assignee: "Alex Silva",
      dueAt: dateAfterHours(7),
      resolvedAt: null,
      comments: [
        {
          author: "Alex Silva",
          content: "Identity provider logs are being reviewed."
        }
      ]
    },
    {
      title: "Notebook performance is very slow",
      description: "Applications take several minutes to open and the device frequently freezes.",
      requesterName: "Lucas Almeida",
      requesterEmail: "lucas.almeida@example.com",
      department: "Sales",
      category: "Hardware",
      priority: "MEDIUM",
      status: "OPEN",
      assignee: null,
      dueAt: dateAfterHours(22),
      resolvedAt: null,
      comments: []
    },
    {
      title: "VPN disconnecting during meetings",
      description: "The VPN connection drops repeatedly when video conferences are active.",
      requesterName: "Ana Ribeiro",
      requesterEmail: "ana.ribeiro@example.com",
      department: "Human Resources",
      category: "Network",
      priority: "CRITICAL",
      status: "WAITING",
      assignee: "Beatriz Lima",
      dueAt: dateAfterHours(-2),
      resolvedAt: null,
      comments: [
        {
          author: "Beatriz Lima",
          content: "Waiting for the user to send the VPN diagnostic report."
        }
      ]
    },
    {
      title: "Install approved design software",
      description: "Request to install the approved design package on a new workstation.",
      requesterName: "Gabriel Martins",
      requesterEmail: "gabriel.martins@example.com",
      department: "Marketing",
      category: "Software",
      priority: "LOW",
      status: "RESOLVED",
      assignee: "Alex Silva",
      dueAt: dateAfterHours(30),
      resolvedAt: new Date().toISOString(),
      comments: [
        {
          author: "Alex Silva",
          content: "Software installed and license activation confirmed."
        }
      ]
    }
  ];

  const seed = db.transaction((tickets) => {
    for (const ticket of tickets) {
      const result = insertTicket.run(ticket);
      const ticketId = Number(result.lastInsertRowid);

      insertAudit.run(
        ticketId,
        "TICKET_CREATED",
        `Ticket created with ${ticket.priority.toLowerCase()} priority.`
      );

      if (ticket.assignee) {
        insertAudit.run(
          ticketId,
          "ASSIGNEE_CHANGED",
          `Ticket assigned to ${ticket.assignee}.`
        );
      }

      for (const comment of ticket.comments) {
        insertComment.run(ticketId, comment.author, comment.content);
        insertAudit.run(
          ticketId,
          "COMMENT_ADDED",
          `${comment.author} added an update.`
        );
      }
    }
  });

  seed(seedTickets);
}

module.exports = db;
