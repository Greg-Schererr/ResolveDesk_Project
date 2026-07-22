const state = {
  currentView: "overview",
  tickets: [],
  selectedTicket: null,
  toastTimeout: null,
  searchTimeout: null
};

const elements = {
  pageEyebrow: document.querySelector("#pageEyebrow"),
  pageTitle: document.querySelector("#pageTitle"),
  pageDescription: document.querySelector("#pageDescription"),
  overviewView: document.querySelector("#overviewView"),
  ticketsView: document.querySelector("#ticketsView"),
  activeTickets: document.querySelector("#activeTickets"),
  criticalTickets: document.querySelector("#criticalTickets"),
  overdueTickets: document.querySelector("#overdueTickets"),
  completionRate: document.querySelector("#completionRate"),
  statusOverview: document.querySelector("#statusOverview"),
  activityList: document.querySelector("#activityList"),
  ticketsTableBody: document.querySelector("#ticketsTableBody"),
  ticketsEmptyState: document.querySelector("#ticketsEmptyState"),
  searchInput: document.querySelector("#searchInput"),
  statusFilter: document.querySelector("#statusFilter"),
  priorityFilter: document.querySelector("#priorityFilter"),
  assigneeFilter: document.querySelector("#assigneeFilter"),
  sortFilter: document.querySelector("#sortFilter"),
  ticketModal: document.querySelector("#ticketModal"),
  ticketModalTitle: document.querySelector("#ticketModalTitle"),
  ticketForm: document.querySelector("#ticketForm"),
  ticketFormError: document.querySelector("#ticketFormError"),
  ticketId: document.querySelector("#ticketId"),
  ticketTitle: document.querySelector("#ticketTitle"),
  ticketDescription: document.querySelector("#ticketDescription"),
  requesterName: document.querySelector("#requesterName"),
  requesterEmail: document.querySelector("#requesterEmail"),
  department: document.querySelector("#department"),
  category: document.querySelector("#category"),
  priority: document.querySelector("#priority"),
  status: document.querySelector("#status"),
  assignee: document.querySelector("#assignee"),
  dueAt: document.querySelector("#dueAt"),
  detailModal: document.querySelector("#detailModal"),
  detailTicketCode: document.querySelector("#detailTicketCode"),
  detailTitle: document.querySelector("#detailTitle"),
  detailDescription: document.querySelector("#detailDescription"),
  detailInformation: document.querySelector("#detailInformation"),
  commentForm: document.querySelector("#commentForm"),
  commentFormError: document.querySelector("#commentFormError"),
  commentTicketId: document.querySelector("#commentTicketId"),
  commentAuthor: document.querySelector("#commentAuthor"),
  commentContent: document.querySelector("#commentContent"),
  commentList: document.querySelector("#commentList"),
  historyList: document.querySelector("#historyList"),
  editTicketButton: document.querySelector("#editTicketButton"),
  deleteTicketButton: document.querySelector("#deleteTicketButton"),
  toast: document.querySelector("#toast")
};

const statusLabels = {
  OPEN: "Open",
  IN_PROGRESS: "In progress",
  WAITING: "Waiting",
  RESOLVED: "Resolved",
  CLOSED: "Closed"
};

const priorityLabels = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  CRITICAL: "Critical"
};

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatDate(value) {
  if (!value) {
    return "—";
  }

  const normalized = value.includes("T")
    ? value
    : `${value.replace(" ", "T")}Z`;

  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short"
  }).format(new Date(normalized));
}

function toDatetimeLocal(value) {
  if (!value) {
    return "";
  }

  const date = new Date(value);
  const offset = date.getTimezoneOffset();
  const localDate = new Date(date.getTime() - offset * 60 * 1000);
  return localDate.toISOString().slice(0, 16);
}

function fromDatetimeLocal(value) {
  return value ? new Date(value).toISOString() : "";
}

async function request(url, options = {}) {
  const response = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      ...options.headers
    },
    ...options
  });

  if (response.status === 204) {
    return null;
  }

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "An unexpected error occurred.");
  }

  return data;
}

function showToast(message) {
  clearTimeout(state.toastTimeout);
  elements.toast.textContent = message;
  elements.toast.classList.remove("hidden");

  state.toastTimeout = setTimeout(() => {
    elements.toast.classList.add("hidden");
  }, 2800);
}

function showFormError(element, message) {
  element.textContent = message;
  element.classList.remove("hidden");
}

function hideFormError(element) {
  element.textContent = "";
  element.classList.add("hidden");
}

function setView(view) {
  state.currentView = view;
  const isOverview = view === "overview";

  elements.overviewView.classList.toggle("hidden", !isOverview);
  elements.ticketsView.classList.toggle("hidden", isOverview);

  document.querySelectorAll("[data-view]").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === view);
  });

  if (isOverview) {
    elements.pageEyebrow.textContent = "SUPPORT OPERATIONS";
    elements.pageTitle.textContent = "Service overview";
    elements.pageDescription.textContent =
      "Track support demand, SLA risk and recent team activity.";
  } else {
    elements.pageEyebrow.textContent = "TICKET MANAGEMENT";
    elements.pageTitle.textContent = "Support tickets";
    elements.pageDescription.textContent =
      "Search, prioritize and manage internal support requests.";
  }
}

async function loadDashboard() {
  const data = await request("/api/dashboard");
  const summary = data.summary;

  elements.activeTickets.textContent = summary.activeTickets || 0;
  elements.criticalTickets.textContent = summary.criticalTickets || 0;
  elements.overdueTickets.textContent = summary.overdueTickets || 0;
  elements.completionRate.textContent = `${summary.completionRate || 0}%`;

  renderStatusOverview(data.statusDistribution, summary.totalTickets || 0);
  renderActivity(data.recentActivity);
}

function renderStatusOverview(distribution, totalTickets) {
  const totals = Object.fromEntries(
    distribution.map((item) => [item.status, item.total])
  );

  elements.statusOverview.innerHTML = "";

  for (const status of Object.keys(statusLabels)) {
    const total = totals[status] || 0;
    const percentage = totalTickets
      ? Math.max(4, Math.round((total / totalTickets) * 100))
      : 0;

    const row = document.createElement("div");
    row.className = "status-row";
    row.innerHTML = `
      <span class="status-label">${statusLabels[status]}</span>
      <div class="status-track">
        <div class="status-fill" style="width: ${percentage}%"></div>
      </div>
      <span class="status-total">${total}</span>
    `;

    elements.statusOverview.appendChild(row);
  }
}

function renderActivity(activity) {
  elements.activityList.innerHTML = "";

  if (activity.length === 0) {
    elements.activityList.innerHTML = `
      <div class="empty-state">
        <strong>No recent activity</strong>
        <span>Ticket changes will appear here.</span>
      </div>
    `;
    return;
  }

  for (const item of activity) {
    const row = document.createElement("div");
    row.className = "activity-item";
    row.innerHTML = `
      <div class="activity-icon">#${item.ticketId}</div>
      <div class="activity-copy">
        <strong>${escapeHtml(item.ticketTitle)}</strong>
        <span>${escapeHtml(item.details)}</span>
        <time>${formatDate(item.createdAt)}</time>
      </div>
    `;

    elements.activityList.appendChild(row);
  }
}

function buildTicketQuery() {
  const params = new URLSearchParams();

  if (elements.searchInput.value.trim()) {
    params.set("search", elements.searchInput.value.trim());
  }

  if (elements.statusFilter.value) {
    params.set("status", elements.statusFilter.value);
  }

  if (elements.priorityFilter.value) {
    params.set("priority", elements.priorityFilter.value);
  }

  if (elements.assigneeFilter.value) {
    params.set("assignee", elements.assigneeFilter.value);
  }

  params.set("sort", elements.sortFilter.value);

  return params.toString();
}

async function loadTickets() {
  state.tickets = await request(`/api/tickets?${buildTicketQuery()}`);
  renderTickets(state.tickets);
}

function renderTickets(tickets) {
  elements.ticketsTableBody.innerHTML = "";
  elements.ticketsEmptyState.classList.toggle("hidden", tickets.length > 0);

  for (const ticket of tickets) {
    const row = document.createElement("tr");
    const statusClass = ticket.status.toLowerCase().replace("_", "-");
    const priorityClass = ticket.priority.toLowerCase();

    row.innerHTML = `
      <td>
        <div class="ticket-title">
          <strong>${escapeHtml(ticket.title)}</strong>
          <span>#${ticket.id} · ${escapeHtml(ticket.category)} · ${escapeHtml(ticket.department)}</span>
        </div>
      </td>
      <td>
        <div class="requester-cell">
          <strong>${escapeHtml(ticket.requesterName)}</strong>
          <span>${escapeHtml(ticket.requesterEmail)}</span>
        </div>
      </td>
      <td>
        <span class="badge ${priorityClass}">
          ${priorityLabels[ticket.priority]}
        </span>
      </td>
      <td>
        <span class="badge ${statusClass}">
          ${statusLabels[ticket.status]}
        </span>
      </td>
      <td>${escapeHtml(ticket.assignee || "Unassigned")}</td>
      <td>
        <div class="sla-cell">
          <time>${formatDate(ticket.dueAt)}</time>
          ${
            ticket.isOverdue
              ? '<span class="badge overdue">Overdue</span>'
              : ""
          }
        </div>
      </td>
      <td>
        <button class="table-action" data-open-ticket="${ticket.id}">
          View
        </button>
      </td>
    `;

    elements.ticketsTableBody.appendChild(row);
  }
}

function defaultDueDate(priority) {
  const hours = {
    LOW: 72,
    MEDIUM: 24,
    HIGH: 8,
    CRITICAL: 4
  };

  return toDatetimeLocal(
    new Date(Date.now() + hours[priority] * 60 * 60 * 1000).toISOString()
  );
}

function openTicketForm(ticket = null) {
  hideFormError(elements.ticketFormError);
  elements.ticketForm.reset();

  elements.ticketModalTitle.textContent = ticket ? "Edit ticket" : "New ticket";
  elements.ticketId.value = ticket?.id || "";
  elements.ticketTitle.value = ticket?.title || "";
  elements.ticketDescription.value = ticket?.description || "";
  elements.requesterName.value = ticket?.requesterName || "";
  elements.requesterEmail.value = ticket?.requesterEmail || "";
  elements.department.value = ticket?.department || "";
  elements.category.value = ticket?.category || "Access";
  elements.priority.value = ticket?.priority || "MEDIUM";
  elements.status.value = ticket?.status || "OPEN";
  elements.assignee.value = ticket?.assignee || "";
  elements.dueAt.value = ticket?.dueAt
    ? toDatetimeLocal(ticket.dueAt)
    : defaultDueDate("MEDIUM");

  elements.ticketModal.showModal();
  elements.ticketTitle.focus();
}

function closeModal(modal) {
  modal.close();
}

async function handleTicketSubmit(event) {
  event.preventDefault();
  hideFormError(elements.ticketFormError);

  const ticketId = Number(elements.ticketId.value);

  const payload = {
    title: elements.ticketTitle.value,
    description: elements.ticketDescription.value,
    requesterName: elements.requesterName.value,
    requesterEmail: elements.requesterEmail.value,
    department: elements.department.value,
    category: elements.category.value,
    priority: elements.priority.value,
    status: elements.status.value,
    assignee: elements.assignee.value,
    dueAt: fromDatetimeLocal(elements.dueAt.value)
  };

  try {
    if (ticketId) {
      await request(`/api/tickets/${ticketId}`, {
        method: "PUT",
        body: JSON.stringify(payload)
      });
      showToast("Ticket updated successfully.");
    } else {
      await request("/api/tickets", {
        method: "POST",
        body: JSON.stringify(payload)
      });
      showToast("Ticket created successfully.");
    }

    closeModal(elements.ticketModal);
    await refreshData();

    if (ticketId && elements.detailModal.open) {
      await openTicketDetails(ticketId);
    }
  } catch (error) {
    showFormError(elements.ticketFormError, error.message);
  }
}

async function openTicketDetails(ticketId) {
  const data = await request(`/api/tickets/${ticketId}`);
  state.selectedTicket = data.ticket;

  elements.detailTicketCode.textContent = `TICKET #${data.ticket.id}`;
  elements.detailTitle.textContent = data.ticket.title;
  elements.detailDescription.textContent = data.ticket.description;
  elements.commentTicketId.value = data.ticket.id;
  elements.commentContent.value = "";
  hideFormError(elements.commentFormError);

  renderTicketInformation(data.ticket);
  renderComments(data.comments);
  renderHistory(data.history);

  if (!elements.detailModal.open) {
    elements.detailModal.showModal();
  }
}

function renderTicketInformation(ticket) {
  const statusClass = ticket.status.toLowerCase().replace("_", "-");
  const priorityClass = ticket.priority.toLowerCase();

  const rows = [
    ["Requester", ticket.requesterName],
    ["E-mail", ticket.requesterEmail],
    ["Department", ticket.department],
    ["Category", ticket.category],
    [
      "Priority",
      `<span class="badge ${priorityClass}">${priorityLabels[ticket.priority]}</span>`
    ],
    [
      "Status",
      `<span class="badge ${statusClass}">${statusLabels[ticket.status]}</span>`
    ],
    ["Assignee", ticket.assignee || "Unassigned"],
    ["SLA due", formatDate(ticket.dueAt)],
    ["Created", formatDate(ticket.createdAt)],
    ["Updated", formatDate(ticket.updatedAt)]
  ];

  elements.detailInformation.innerHTML = rows
    .map(
      ([label, value]) => `
        <div>
          <dt>${label}</dt>
          <dd>${value}</dd>
        </div>
      `
    )
    .join("");
}

function renderComments(comments) {
  elements.commentList.innerHTML = "";

  if (comments.length === 0) {
    elements.commentList.innerHTML = `
      <div class="empty-state">
        <strong>No comments yet</strong>
        <span>Add the first internal update.</span>
      </div>
    `;
    return;
  }

  for (const comment of comments) {
    const item = document.createElement("article");
    item.className = "comment-item";
    item.innerHTML = `
      <strong>${escapeHtml(comment.author)}</strong>
      <p>${escapeHtml(comment.content)}</p>
      <time>${formatDate(comment.createdAt)}</time>
    `;
    elements.commentList.appendChild(item);
  }
}

function renderHistory(history) {
  elements.historyList.innerHTML = "";

  for (const entry of history) {
    const item = document.createElement("article");
    item.className = "history-item";
    item.innerHTML = `
      <strong>${escapeHtml(entry.action.replaceAll("_", " "))}</strong>
      <p>${escapeHtml(entry.details)}</p>
      <time>${formatDate(entry.createdAt)}</time>
    `;
    elements.historyList.appendChild(item);
  }
}

async function handleCommentSubmit(event) {
  event.preventDefault();
  hideFormError(elements.commentFormError);

  const ticketId = Number(elements.commentTicketId.value);

  try {
    await request(`/api/tickets/${ticketId}/comments`, {
      method: "POST",
      body: JSON.stringify({
        author: elements.commentAuthor.value,
        content: elements.commentContent.value
      })
    });

    elements.commentContent.value = "";
    showToast("Update added.");
    await Promise.all([openTicketDetails(ticketId), loadDashboard()]);
  } catch (error) {
    showFormError(elements.commentFormError, error.message);
  }
}

async function deleteSelectedTicket() {
  const ticket = state.selectedTicket;

  if (!ticket) {
    return;
  }

  const confirmed = window.confirm(
    `Delete ticket #${ticket.id} "${ticket.title}"? This action cannot be undone.`
  );

  if (!confirmed) {
    return;
  }

  try {
    await request(`/api/tickets/${ticket.id}`, {
      method: "DELETE"
    });

    closeModal(elements.detailModal);
    state.selectedTicket = null;
    showToast("Ticket deleted.");
    await refreshData();
  } catch (error) {
    showToast(error.message);
  }
}

function exportTicketsCsv() {
  if (state.tickets.length === 0) {
    showToast("There are no tickets to export.");
    return;
  }

  const headers = [
    "ID",
    "Title",
    "Requester",
    "Requester Email",
    "Department",
    "Category",
    "Priority",
    "Status",
    "Assignee",
    "Due At",
    "Created At"
  ];

  const rows = state.tickets.map((ticket) => [
    ticket.id,
    ticket.title,
    ticket.requesterName,
    ticket.requesterEmail,
    ticket.department,
    ticket.category,
    priorityLabels[ticket.priority],
    statusLabels[ticket.status],
    ticket.assignee || "Unassigned",
    ticket.dueAt,
    ticket.createdAt
  ]);

  const csv = [headers, ...rows]
    .map((row) =>
      row
        .map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`)
        .join(",")
    )
    .join("\n");

  const blob = new Blob([`\uFEFF${csv}`], {
    type: "text/csv;charset=utf-8"
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "resolvedesk-tickets.csv";
  link.click();
  URL.revokeObjectURL(url);
}

async function refreshData() {
  await Promise.all([loadDashboard(), loadTickets()]);
}

document.querySelectorAll("[data-view]").forEach((button) => {
  button.addEventListener("click", () => setView(button.dataset.view));
});

document.querySelector("#newTicketButton").addEventListener("click", () => {
  openTicketForm();
});

document.querySelector("#exportButton").addEventListener("click", async () => {
  await loadTickets();
  exportTicketsCsv();
});

document.querySelectorAll("[data-close]").forEach((button) => {
  button.addEventListener("click", () => {
    closeModal(document.querySelector(`#${button.dataset.close}`));
  });
});

elements.priority.addEventListener("change", () => {
  if (!elements.ticketId.value) {
    elements.dueAt.value = defaultDueDate(elements.priority.value);
  }
});

elements.ticketForm.addEventListener("submit", handleTicketSubmit);
elements.commentForm.addEventListener("submit", handleCommentSubmit);
elements.deleteTicketButton.addEventListener("click", deleteSelectedTicket);

elements.editTicketButton.addEventListener("click", () => {
  if (!state.selectedTicket) {
    return;
  }

  openTicketForm(state.selectedTicket);
});

elements.ticketsTableBody.addEventListener("click", (event) => {
  const button = event.target.closest("[data-open-ticket]");

  if (button) {
    openTicketDetails(Number(button.dataset.openTicket)).catch((error) => {
      showToast(error.message);
    });
  }
});

elements.searchInput.addEventListener("input", () => {
  clearTimeout(state.searchTimeout);
  state.searchTimeout = setTimeout(() => {
    loadTickets().catch((error) => showToast(error.message));
  }, 250);
});

[
  elements.statusFilter,
  elements.priorityFilter,
  elements.assigneeFilter,
  elements.sortFilter
].forEach((filter) => {
  filter.addEventListener("change", () => {
    loadTickets().catch((error) => showToast(error.message));
  });
});

[elements.ticketModal, elements.detailModal].forEach((modal) => {
  modal.addEventListener("click", (event) => {
    if (event.target === modal) {
      closeModal(modal);
    }
  });
});

setView("overview");

refreshData().catch((error) => {
  console.error(error);
  showToast("Unable to load application data.");
});
