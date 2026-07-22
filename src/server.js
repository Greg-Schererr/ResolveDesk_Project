const path = require("path");
const express = require("express");
const db = require("./database");

const app = express();
const PORT = process.env.PORT || 3000;

const VALID_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
const VALID_STATUSES = ["OPEN", "IN_PROGRESS", "WAITING", "RESOLVED", "CLOSED"];

app.use(express.json({ limit: "200kb" }));
app.use(express.static(path.join(__dirname, "..", "public")));

function text(value) {
  return String(value ?? "").trim();
}

function normalizeNullable(value) {
  const normalized = text(value);
  return normalized || null;
}

function calculateDefaultDueDate(priority) {
  const hoursByPriority = {
    LOW: 72,
    MEDIUM: 24,
    HIGH: 8,
    CRITICAL: 4
  };

  return new Date(
    Date.now() + hoursByPriority[priority] * 60 * 60 * 1000
  ).toISOString();
}

function normalizeTicket(body) {
  const priority = text(body.priority).toUpperCase();
  const status = text(body.status || "OPEN").toUpperCase();

  return {
    title: text(body.title),
    description: text(body.description),
    requesterName: text(body.requesterName),
    requesterEmail: text(body.requesterEmail).toLowerCase(),
    department: text(body.department),
    category: text(body.category),
    priority,
    status,
    assignee: normalizeNullable(body.assignee),
    dueAt: text(body.dueAt) || calculateDefaultDueDate(priority)
  };
}

function validateTicket(ticket) {
  const requiredValues = [
    ticket.title,
    ticket.description,
    ticket.requesterName,
    ticket.requesterEmail,
    ticket.department,
    ticket.category
  ];

  if (requiredValues.some((value) => !value)) {
    return "All required fields must be completed.";
  }

  if (ticket.title.length > 120) {
    return "Title must contain at most 120 characters.";
  }

  if (ticket.description.length > 3000) {
    return "Description must contain at most 3000 characters.";
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ticket.requesterEmail)) {
    return "Requester e-mail is invalid.";
  }

  if (!VALID_PRIORITIES.includes(ticket.priority)) {
    return "Priority is invalid.";
  }

  if (!VALID_STATUSES.includes(ticket.status)) {
    return "Status is invalid.";
  }

  if (Number.isNaN(Date.parse(ticket.dueAt))) {
    return "Due date is invalid.";
  }

  return null;
}

function getTicketById(ticketId) {
  return db.prepare(`
    SELECT
      id,
      title,
      description,
      requester_name AS requesterName,
      requester_email AS requesterEmail,
      department,
      category,
      priority,
      status,
      assignee,
      due_at AS dueAt,
      resolved_at AS resolvedAt,
      created_at AS createdAt,
      updated_at AS updatedAt,
      CASE
        WHEN status NOT IN ('RESOLVED', 'CLOSED')
          AND datetime(due_at) < datetime('now')
        THEN 1
        ELSE 0
      END AS isOverdue
    FROM tickets
    WHERE id = ?
  `).get(ticketId);
}

function addAudit(ticketId, action, details) {
  db.prepare(`
    INSERT INTO audit_logs (ticket_id, action, details)
    VALUES (?, ?, ?)
  `).run(ticketId, action, details);
}

app.get("/api/dashboard", (req, res) => {
  const summary = db.prepare(`
    SELECT
      COUNT(*) AS totalTickets,
      SUM(CASE WHEN status IN ('OPEN', 'IN_PROGRESS', 'WAITING') THEN 1 ELSE 0 END) AS activeTickets,
      SUM(CASE WHEN priority = 'CRITICAL' AND status NOT IN ('RESOLVED', 'CLOSED') THEN 1 ELSE 0 END) AS criticalTickets,
      SUM(
        CASE
          WHEN status NOT IN ('RESOLVED', 'CLOSED')
            AND datetime(due_at) < datetime('now')
          THEN 1
          ELSE 0
        END
      ) AS overdueTickets,
      SUM(CASE WHEN status IN ('RESOLVED', 'CLOSED') THEN 1 ELSE 0 END) AS completedTickets
    FROM tickets
  `).get();

  const completionRate = summary.totalTickets
    ? Math.round((summary.completedTickets / summary.totalTickets) * 100)
    : 0;

  const statusDistribution = db.prepare(`
    SELECT status, COUNT(*) AS total
    FROM tickets
    GROUP BY status
  `).all();

  const recentActivity = db.prepare(`
    SELECT
      audit_logs.id,
      audit_logs.action,
      audit_logs.details,
      audit_logs.created_at AS createdAt,
      tickets.id AS ticketId,
      tickets.title AS ticketTitle
    FROM audit_logs
    INNER JOIN tickets ON tickets.id = audit_logs.ticket_id
    ORDER BY audit_logs.id DESC
    LIMIT 8
  `).all();

  res.json({
    summary: {
      ...summary,
      completionRate
    },
    statusDistribution,
    recentActivity
  });
});

app.get("/api/tickets", (req, res) => {
  const search = text(req.query.search);
  const status = text(req.query.status).toUpperCase();
  const priority = text(req.query.priority).toUpperCase();
  const assignee = text(req.query.assignee);
  const sort = text(req.query.sort) || "newest";

  const conditions = [];
  const params = {};

  if (search) {
    conditions.push(`
      (
        title LIKE @search
        OR requester_name LIKE @search
        OR requester_email LIKE @search
        OR department LIKE @search
        OR category LIKE @search
        OR CAST(id AS TEXT) LIKE @search
      )
    `);
    params.search = `%${search}%`;
  }

  if (status && VALID_STATUSES.includes(status)) {
    conditions.push("status = @status");
    params.status = status;
  }

  if (priority && VALID_PRIORITIES.includes(priority)) {
    conditions.push("priority = @priority");
    params.priority = priority;
  }

  if (assignee === "UNASSIGNED") {
    conditions.push("(assignee IS NULL OR assignee = '')");
  } else if (assignee) {
    conditions.push("assignee = @assignee");
    params.assignee = assignee;
  }

  const sortMap = {
    newest: "id DESC",
    oldest: "id ASC",
    dueSoon: "datetime(due_at) ASC",
    priority: `
      CASE priority
        WHEN 'CRITICAL' THEN 1
        WHEN 'HIGH' THEN 2
        WHEN 'MEDIUM' THEN 3
        ELSE 4
      END,
      id DESC
    `
  };

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  const tickets = db.prepare(`
    SELECT
      id,
      title,
      requester_name AS requesterName,
      requester_email AS requesterEmail,
      department,
      category,
      priority,
      status,
      assignee,
      due_at AS dueAt,
      created_at AS createdAt,
      updated_at AS updatedAt,
      CASE
        WHEN status NOT IN ('RESOLVED', 'CLOSED')
          AND datetime(due_at) < datetime('now')
        THEN 1
        ELSE 0
      END AS isOverdue
    FROM tickets
    ${where}
    ORDER BY ${sortMap[sort] || sortMap.newest}
  `).all(params);

  res.json(tickets);
});

app.get("/api/tickets/:id", (req, res) => {
  const ticketId = Number(req.params.id);

  if (!Number.isInteger(ticketId) || ticketId <= 0) {
    return res.status(400).json({ error: "Invalid ticket ID." });
  }

  const ticket = getTicketById(ticketId);

  if (!ticket) {
    return res.status(404).json({ error: "Ticket not found." });
  }

  const comments = db.prepare(`
    SELECT
      id,
      author,
      content,
      created_at AS createdAt
    FROM comments
    WHERE ticket_id = ?
    ORDER BY id DESC
  `).all(ticketId);

  const history = db.prepare(`
    SELECT
      id,
      action,
      details,
      created_at AS createdAt
    FROM audit_logs
    WHERE ticket_id = ?
    ORDER BY id DESC
  `).all(ticketId);

  res.json({ ticket, comments, history });
});

app.post("/api/tickets", (req, res) => {
  const ticket = normalizeTicket(req.body);
  const validationError = validateTicket(ticket);

  if (validationError) {
    return res.status(400).json({ error: validationError });
  }

  const createTicket = db.transaction(() => {
    const result = db.prepare(`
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
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      ticket.title,
      ticket.description,
      ticket.requesterName,
      ticket.requesterEmail,
      ticket.department,
      ticket.category,
      ticket.priority,
      ticket.status,
      ticket.assignee,
      ticket.dueAt,
      ["RESOLVED", "CLOSED"].includes(ticket.status)
        ? new Date().toISOString()
        : null
    );

    const ticketId = Number(result.lastInsertRowid);

    addAudit(
      ticketId,
      "TICKET_CREATED",
      `Ticket created with ${ticket.priority.toLowerCase()} priority.`
    );

    if (ticket.assignee) {
      addAudit(
        ticketId,
        "ASSIGNEE_CHANGED",
        `Ticket assigned to ${ticket.assignee}.`
      );
    }

    return ticketId;
  });

  const ticketId = createTicket();
  res.status(201).json(getTicketById(ticketId));
});

app.put("/api/tickets/:id", (req, res) => {
  const ticketId = Number(req.params.id);

  if (!Number.isInteger(ticketId) || ticketId <= 0) {
    return res.status(400).json({ error: "Invalid ticket ID." });
  }

  const existingTicket = getTicketById(ticketId);

  if (!existingTicket) {
    return res.status(404).json({ error: "Ticket not found." });
  }

  const ticket = normalizeTicket(req.body);
  const validationError = validateTicket(ticket);

  if (validationError) {
    return res.status(400).json({ error: validationError });
  }

  const updateTicket = db.transaction(() => {
    const resolvedAt = ["RESOLVED", "CLOSED"].includes(ticket.status)
      ? existingTicket.resolvedAt || new Date().toISOString()
      : null;

    db.prepare(`
      UPDATE tickets
      SET
        title = ?,
        description = ?,
        requester_name = ?,
        requester_email = ?,
        department = ?,
        category = ?,
        priority = ?,
        status = ?,
        assignee = ?,
        due_at = ?,
        resolved_at = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      ticket.title,
      ticket.description,
      ticket.requesterName,
      ticket.requesterEmail,
      ticket.department,
      ticket.category,
      ticket.priority,
      ticket.status,
      ticket.assignee,
      ticket.dueAt,
      resolvedAt,
      ticketId
    );

    if (existingTicket.status !== ticket.status) {
      addAudit(
        ticketId,
        "STATUS_CHANGED",
        `Status changed from ${existingTicket.status} to ${ticket.status}.`
      );
    }

    if (existingTicket.priority !== ticket.priority) {
      addAudit(
        ticketId,
        "PRIORITY_CHANGED",
        `Priority changed from ${existingTicket.priority} to ${ticket.priority}.`
      );
    }

    if ((existingTicket.assignee || null) !== ticket.assignee) {
      addAudit(
        ticketId,
        "ASSIGNEE_CHANGED",
        ticket.assignee
          ? `Ticket assigned to ${ticket.assignee}.`
          : "Ticket became unassigned."
      );
    }

    if (existingTicket.dueAt !== ticket.dueAt) {
      addAudit(ticketId, "DUE_DATE_CHANGED", "SLA due date was updated.");
    }

    addAudit(ticketId, "TICKET_UPDATED", "Ticket information was updated.");
  });

  updateTicket();
  res.json(getTicketById(ticketId));
});

app.delete("/api/tickets/:id", (req, res) => {
  const ticketId = Number(req.params.id);

  if (!Number.isInteger(ticketId) || ticketId <= 0) {
    return res.status(400).json({ error: "Invalid ticket ID." });
  }

  const result = db.prepare("DELETE FROM tickets WHERE id = ?").run(ticketId);

  if (result.changes === 0) {
    return res.status(404).json({ error: "Ticket not found." });
  }

  res.status(204).send();
});

app.post("/api/tickets/:id/comments", (req, res) => {
  const ticketId = Number(req.params.id);
  const author = text(req.body.author);
  const content = text(req.body.content);

  if (!Number.isInteger(ticketId) || ticketId <= 0) {
    return res.status(400).json({ error: "Invalid ticket ID." });
  }

  if (!getTicketById(ticketId)) {
    return res.status(404).json({ error: "Ticket not found." });
  }

  if (!author || !content) {
    return res.status(400).json({ error: "Author and comment are required." });
  }

  if (content.length > 2000) {
    return res.status(400).json({ error: "Comment must contain at most 2000 characters." });
  }

  const addComment = db.transaction(() => {
    const result = db.prepare(`
      INSERT INTO comments (ticket_id, author, content)
      VALUES (?, ?, ?)
    `).run(ticketId, author, content);

    addAudit(ticketId, "COMMENT_ADDED", `${author} added an update.`);

    return Number(result.lastInsertRowid);
  });

  const commentId = addComment();

  const comment = db.prepare(`
    SELECT
      id,
      author,
      content,
      created_at AS createdAt
    FROM comments
    WHERE id = ?
  `).get(commentId);

  res.status(201).json(comment);
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "..", "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`ResolveDesk is running at http://localhost:${PORT}`);
});
