(() => {
  "use strict";

  const KIND_LABELS = {
    book: "书籍输出",
    article: "文章",
    thought: "思考",
    experiment: "实验",
    review: "复盘"
  };

  const STATUS_LABELS = {
    seedling: "幼苗",
    growing: "生长中",
    evergreen: "常青"
  };

  const CATEGORY_LABELS = {
    product: "产品",
    system: "系统",
    tool: "工具",
    research: "研究"
  };

  const MONTH_LABELS = ["一月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "十一月", "十二月"];
  const CLIENT_ID_KEY = "mingyue-garden-client-id";
  const ADMIN_TOKEN_KEY = "mingyue-garden-admin-token";
  const VISITOR_NAME_KEY = "mingyue-garden-visitor-name";

  const state = {
    content: null,
    social: { likes: {}, comments: [] },
    socialAdmin: { proposals: [], comments: [] },
    activeFilter: "all",
    activeAuthoringTab: "notes",
    selectedNoteId: null,
    selectedProjectId: null,
    editingNoteId: null,
    editingProjectId: null,
    dialogTrigger: null,
    adminToken: sessionStorage.getItem(ADMIN_TOKEN_KEY) || "",
    isAdmin: false,
    apiOnline: false,
    searchQuery: "",
    pendingProposalTarget: null,
    revealObserver: null
  };

  const elements = {
    header: document.getElementById("site-header"),
    menuTrigger: document.getElementById("menu-trigger"),
    mobileNav: document.getElementById("mobile-nav"),
    manageTrigger: document.getElementById("manage-trigger"),
    projectGrid: document.getElementById("project-grid"),
    projectCount: document.getElementById("project-count"),
    topicList: document.getElementById("topic-list"),
    methodTimeline: document.getElementById("method-timeline"),
    knowledgeCollections: document.querySelector(".knowledge-collections"),
    heroProjectCount: document.getElementById("hero-project-count"),
    heroTopicCount: document.getElementById("hero-topic-count"),
    searchDialog: document.getElementById("search-dialog"),
    searchInput: document.getElementById("search-input"),
    searchGuide: document.getElementById("search-guide"),
    searchResults: document.getElementById("search-results"),
    projectDialog: document.getElementById("project-dialog"),
    projectContent: document.getElementById("project-dialog-content"),
    noteDialog: document.getElementById("note-dialog"),
    noteContent: document.getElementById("note-dialog-content"),
    topicDialog: document.getElementById("topic-dialog"),
    topicContent: document.getElementById("topic-dialog-content"),
    proposalDialog: document.getElementById("proposal-dialog"),
    proposalForm: document.getElementById("proposal-form"),
    proposalTargetName: document.getElementById("proposal-target-name"),
    annualDialog: document.getElementById("annual-dialog"),
    authoringDialog: document.getElementById("authoring-dialog"),
    authoringLogin: document.getElementById("authoring-login"),
    authoringApp: document.getElementById("authoring-app"),
    authoringStatus: document.getElementById("authoring-status"),
    logoutButton: document.getElementById("logout-button"),
    adminLoginForm: document.getElementById("admin-login-form"),
    adminTokenInput: document.getElementById("admin-token-input"),
    loginMessage: document.getElementById("login-message"),
    noteAdminList: document.getElementById("note-admin-list"),
    projectAdminList: document.getElementById("project-admin-list"),
    noteEditorForm: document.getElementById("note-editor-form"),
    noteEditorHeading: document.getElementById("note-editor-heading"),
    projectEditorForm: document.getElementById("project-editor-form"),
    projectEditorHeading: document.getElementById("project-editor-heading"),
    noteTopicSelect: document.getElementById("note-topic-select"),
    noteGroupSelect: document.getElementById("note-group-select"),
    noteMarkdown: document.getElementById("note-markdown"),
    notePreview: document.getElementById("note-preview"),
    markdownUpload: document.getElementById("markdown-upload"),
    noteEditorMessage: document.getElementById("note-editor-message"),
    projectEditorMessage: document.getElementById("project-editor-message"),
    proposalAdminList: document.getElementById("proposal-admin-list"),
    commentAdminList: document.getElementById("comment-admin-list"),
    contentImport: document.getElementById("content-import"),
    toast: document.getElementById("toast")
  };

  let toastTimer = null;
  let scrollFrame = null;

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function safeUrl(value, fallback = "") {
    const candidate = String(value || "").trim();
    if (!candidate) {
      return fallback;
    }
    if (/^(javascript|data|vbscript):/i.test(candidate)) {
      return fallback;
    }
    return candidate;
  }

  function splitList(value) {
    if (Array.isArray(value)) {
      return value.map((item) => String(item).trim()).filter(Boolean);
    }
    return String(value || "")
      .split(/[,，]/)
      .map((item) => item.trim())
      .filter(Boolean);
  }

  function parseDateParts(value) {
    const [year = "", month = "", day = ""] = String(value || "").split("-");
    return {
      year,
      month: Number(month),
      day,
      monthLabel: MONTH_LABELS[Number(month) - 1] || ""
    };
  }

  function formatDateLabel(value) {
    const parts = parseDateParts(value);
    if (!parts.year || !parts.month || !parts.day) {
      return value || "日期未定";
    }
    return `${parts.year} 年 ${parts.month} 月 ${Number(parts.day)} 日`;
  }

  function formatShortDate(value) {
    const parts = parseDateParts(value);
    if (!parts.month || !parts.day) {
      return value || "";
    }
    return `${String(parts.month).padStart(2, "0")}.${String(parts.day).padStart(2, "0")}`;
  }

  function todayValue() {
    const now = new Date();
    const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 10);
  }

  function uid(prefix) {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return `${prefix}-${window.crypto.randomUUID()}`;
    }
    return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function clientId() {
    let id = localStorage.getItem(CLIENT_ID_KEY);
    if (!id) {
      id = uid("visitor");
      localStorage.setItem(CLIENT_ID_KEY, id);
    }
    return id;
  }

  function renderIcons() {
    if (window.lucide && typeof window.lucide.createIcons === "function") {
      window.lucide.createIcons();
    }
  }

  function showToast(message) {
    if (!elements.toast) {
      return;
    }
    window.clearTimeout(toastTimer);
    elements.toast.textContent = message;
    elements.toast.classList.add("is-visible");
    toastTimer = window.setTimeout(() => {
      elements.toast.classList.remove("is-visible");
    }, 2600);
  }

  function showFormMessage(element, message, isError = false) {
    if (!element) {
      return;
    }
    element.textContent = message;
    element.classList.toggle("is-error", isError);
  }

  function lockPage() {
    document.body.classList.add("is-locked");
  }

  function unlockPageIfNeeded() {
    if (!document.querySelector("dialog[open]")) {
      document.body.classList.remove("is-locked");
    }
  }

  function openDialog(dialog, trigger) {
    if (!dialog) {
      return;
    }
    state.dialogTrigger = trigger || document.activeElement;
    if (typeof dialog.showModal === "function") {
      dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }
    lockPage();
    renderIcons();
  }

  function closeDialog(dialog) {
    if (!dialog) {
      return;
    }
    if (typeof dialog.close === "function" && dialog.open) {
      dialog.close();
    } else {
      dialog.removeAttribute("open");
      unlockPageIfNeeded();
    }
  }

  async function apiRequest(url, options = {}) {
    const headers = new Headers(options.headers || {});
    if (options.body && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    const token = options.token ?? state.adminToken;
    if (token) {
      headers.set("x-admin-token", token);
    }

    const response = await fetch(url, {
      ...options,
      headers,
      cache: "no-store"
    });
    const contentType = response.headers.get("content-type") || "";
    const payload = contentType.includes("application/json")
      ? await response.json()
      : await response.text();

    if (!response.ok) {
      const error = new Error(payload?.error || payload || "请求失败");
      error.status = response.status;
      throw error;
    }

    return payload;
  }

  function normalizeContent(content) {
    return {
      version: 2,
      updatedAt: content.updatedAt || "",
      site: content.site || { name: "我心如明月", tagline: "路从现在开始……" },
      topics: Array.isArray(content.topics) ? content.topics : [],
      projects: Array.isArray(content.projects) ? content.projects : [],
      notes: Array.isArray(content.notes) ? content.notes : [],
      milestones: Array.isArray(content.milestones) ? content.milestones : []
    };
  }

  async function loadContent({ quiet = false } = {}) {
    try {
      const [content, social] = await Promise.all([
        apiRequest("/api/content"),
        apiRequest("/api/social")
      ]);
      state.content = normalizeContent(content);
      state.social = {
        likes: social.likes || {},
        comments: social.comments || []
      };
      state.apiOnline = true;

      if (state.adminToken) {
        state.isAdmin = await verifyAdmin(state.adminToken, true);
      }
    } catch (error) {
      try {
        const [contentResponse, socialResponse] = await Promise.all([
          fetch("data/content.json", { cache: "no-store" }),
          fetch("data/social.json", { cache: "no-store" })
        ]);
        if (!contentResponse.ok) {
          throw new Error(`静态内容读取失败：${contentResponse.status}`);
        }
        state.content = normalizeContent(await contentResponse.json());
        state.social = socialResponse.ok
          ? {
            likes: (await socialResponse.json()).likes || {},
            comments: []
          }
          : { likes: {}, comments: [] };
        state.apiOnline = false;
        if (!quiet) {
          showToast("当前为只读展示模式，互动与在线编辑需要连接 Node 服务。");
        }
      } catch (fallbackError) {
        state.apiOnline = false;
        if (!quiet) {
          showToast("内容服务未连接，请通过 npm start 启动数字花园。");
        }
        console.warn("无法读取静态内容回退", fallbackError);
      }
      console.warn("无法读取数字花园内容", error);
    }
  }

  async function refreshSocial() {
    if (!state.apiOnline) {
      return;
    }
    try {
      const social = await apiRequest("/api/social");
      state.social = {
        likes: social.likes || {},
        comments: social.comments || []
      };
      renderProjects();
      renderIcons();
    } catch (error) {
      console.warn("无法刷新公开互动数据", error);
    }
  }

  function sortedProjects() {
    return [...(state.content?.projects || [])].sort((a, b) => {
      const orderDifference = Number(a.order || 999) - Number(b.order || 999);
      if (orderDifference !== 0) {
        return orderDifference;
      }
      return String(b.releaseDate || "").localeCompare(String(a.releaseDate || ""));
    });
  }

  function sortedTopics() {
    return [...(state.content?.topics || [])].sort((a, b) => Number(a.order || 999) - Number(b.order || 999));
  }

  function visibleNotes() {
    return [...(state.content?.notes || [])].sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  }

  function getProject(id) {
    return state.content?.projects.find((project) => project.id === id);
  }

  function getNote(id) {
    return state.content?.notes.find((note) => note.id === id);
  }

  function getTopic(id) {
    return state.content?.topics.find((topic) => topic.id === id);
  }

  function getGroup(topicId, groupId) {
    return getTopic(topicId)?.groups?.find((group) => group.id === groupId);
  }

  function targetKey(type, id) {
    return `${type}:${id}`;
  }

  function likeCount(type, id) {
    return Number(state.social.likes[targetKey(type, id)]) || 0;
  }

  function targetComments(type, id) {
    return state.social.comments
      .filter((comment) => comment.targetType === type && comment.targetId === id && comment.status === "approved")
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }

  function ratingStats(type, id) {
    const ratings = targetComments(type, id)
      .map((comment) => Number(comment.rating))
      .filter((rating) => rating >= 1 && rating <= 5);
    if (!ratings.length) {
      return { average: 0, count: 0 };
    }
    return {
      average: ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length,
      count: ratings.length
    };
  }

  function ratingText(type, id) {
    const stats = ratingStats(type, id);
    return stats.count ? `★ ${stats.average.toFixed(1)} · ${stats.count} 人` : "暂无评分";
  }

  function statusLabel(status) {
    return STATUS_LABELS[status] || "生长中";
  }

  function kindLabel(kind) {
    return KIND_LABELS[kind] || "文章";
  }

  function renderHero() {
    const projectCount = state.content?.projects.length || 0;
    const topicCount = state.content?.topics.length || 0;
    elements.heroProjectCount.textContent = String(projectCount).padStart(2, "0");
    elements.heroTopicCount.textContent = String(topicCount).padStart(2, "0");
  }

  function projectCardMarkup(project, index) {
    const tags = Array.isArray(project.tags) ? project.tags : [];
    const stack = Array.isArray(project.stack) ? project.stack : [];
    const metaItems = (stack.length ? stack : tags).slice(0, 3);
    const image = safeUrl(project.image, "assets/hero-garden.png");
    const demoUrl = safeUrl(project.demoUrl);
    const docUrl = safeUrl(project.docUrl);
    const codeUrl = safeUrl(project.codeUrl);

    return `
      <article class="project-card${index === 0 ? " project-featured" : ""}" data-category="${escapeHtml(project.category)}" data-project-card data-project-id="${escapeHtml(project.id)}">
        <figure class="project-media">
          <img src="${escapeHtml(image)}" alt="${escapeHtml(project.imageAlt || project.title)}" loading="${index === 0 ? "eager" : "lazy"}">
          <figcaption>${escapeHtml(String(project.category || "project").toUpperCase())} / ${escapeHtml(project.year || "")}</figcaption>
        </figure>
        <div class="project-body">
          <div class="project-head">
            <div>
              <p class="project-kicker">${escapeHtml(project.subtitle || project.categoryLabel || "")}</p>
              <h3>${escapeHtml(project.title)}</h3>
            </div>
            <button class="round-arrow" type="button" data-open-project="${escapeHtml(project.id)}" aria-label="查看${escapeHtml(project.title)}详情">
              <i data-lucide="arrow-up-right" aria-hidden="true"></i>
            </button>
          </div>
          <p class="project-summary">${escapeHtml(project.summary || "")}</p>
          <div class="project-meta">
            ${metaItems.map((item) => `<span>${escapeHtml(item)}</span>`).join("")}
            <span>${escapeHtml(ratingText("project", project.id))}</span>
          </div>
          <div class="project-actions">
            <button type="button" data-open-project="${escapeHtml(project.id)}"><i data-lucide="play" aria-hidden="true"></i>简介</button>
            ${demoUrl ? `<a href="${escapeHtml(demoUrl)}"><i data-lucide="external-link" aria-hidden="true"></i>示例</a>` : ""}
            ${docUrl ? `<a href="${escapeHtml(docUrl)}"><i data-lucide="file-text" aria-hidden="true"></i>文档</a>` : ""}
            ${codeUrl ? `<a href="${escapeHtml(codeUrl)}"><i data-lucide="code-2" aria-hidden="true"></i>代码</a>` : ""}
            <button class="like-action" type="button" data-like-type="project" data-like-id="${escapeHtml(project.id)}">
              <i data-lucide="heart" aria-hidden="true"></i><span data-like-count="${escapeHtml(targetKey("project", project.id))}">${likeCount("project", project.id)}</span>
            </button>
            <button type="button" data-open-proposal-type="project" data-open-proposal-id="${escapeHtml(project.id)}"><i data-lucide="message-square-plus" aria-hidden="true"></i>协作</button>
          </div>
        </div>
      </article>
    `;
  }

  function renderProjects() {
    if (!state.content || !elements.projectGrid) {
      return;
    }
    elements.projectGrid.innerHTML = sortedProjects().map(projectCardMarkup).join("");
    applyProjectFilter(state.activeFilter);
    observeReveals(elements.projectGrid);
  }

  function applyProjectFilter(filter) {
    state.activeFilter = filter;
    let visibleCount = 0;
    document.querySelectorAll("[data-project-filter]").forEach((button) => {
      const isActive = button.dataset.projectFilter === filter;
      button.classList.toggle("is-active", isActive);
      button.setAttribute("aria-selected", String(isActive));
    });
    document.querySelectorAll("[data-project-card]").forEach((card) => {
      const visible = filter === "all" || card.dataset.category === filter;
      card.hidden = !visible;
      if (visible) {
        visibleCount += 1;
      }
    });
    elements.projectCount.textContent = `${visibleCount} 个项目`;
  }

  function topicRowMarkup(topic, index) {
    const notes = visibleNotes().filter((note) => note.topicId === topic.id);
    const latest = notes[0];
    const groupSummary = (topic.groups || [])
      .map((group) => {
        const count = notes.filter((note) => note.groupId === group.id).length;
        return count ? `<span>${escapeHtml(group.title)} ${count}</span>` : "";
      })
      .filter(Boolean)
      .join("");

    return `
      <article class="topic-row">
        <span class="topic-index">${String(index + 1).padStart(2, "0")}</span>
        <div class="topic-copy">
          <div class="topic-title-line">
            <h3>${escapeHtml(topic.title)}</h3>
            <span>${notes.length} NOTES</span>
          </div>
          <p>${escapeHtml(topic.description || "")}</p>
          <div class="topic-group-list">${groupSummary || "<span>等待第一篇内容</span>"}</div>
          <div class="topic-actions">
            ${latest ? `<button class="note-link" type="button" data-open-note="${escapeHtml(latest.id)}">${escapeHtml(latest.title)} <i data-lucide="arrow-right" aria-hidden="true"></i></button>` : ""}
            <button class="topic-open-button" type="button" data-open-topic="${escapeHtml(topic.id)}">打开专题 <i data-lucide="folder-open" aria-hidden="true"></i></button>
          </div>
        </div>
      </article>
    `;
  }

  function renderTopics() {
    if (!state.content || !elements.topicList) {
      return;
    }
    elements.topicList.innerHTML = sortedTopics().map(topicRowMarkup).join("");
  }

  function renderCollections() {
    if (!state.content || !elements.knowledgeCollections) {
      return;
    }
    const notes = visibleNotes();
    const bookNotes = notes.filter((note) => note.kind === "book");
    const agentNotes = notes.filter((note) => note.topicId === "ai-agent");
    const articleNotes = notes.filter((note) => ["article", "thought"].includes(note.kind));
    const collection = (label, title, description, items, emptyAction) => `
      <article class="collection-item">
        <span>${label}</span>
        <h3>${title}</h3>
        <p>${description}</p>
        ${items.length
          ? items.slice(0, 2).map((note) => `<button class="note-link" type="button" data-open-note="${escapeHtml(note.id)}">${escapeHtml(note.title)} <i data-lucide="arrow-right" aria-hidden="true"></i></button>`).join("")
          : `<button class="note-link" type="button" data-open-authoring="notes">${emptyAction} <i data-lucide="plus" aria-hidden="true"></i></button>`}
      </article>
    `;

    elements.knowledgeCollections.innerHTML = [
      collection("01 / BOOK LIST", "从阅读到行动", "把书里的判断写回自己的问题与行动。", bookNotes, "添加书籍输出"),
      collection("02 / LEARNING PATH", "从 LLM 到 Agent Skill", "沿着上下文、工具、约束与验证建立系统理解。", agentNotes, "添加学习笔记"),
      collection("03 / ARTICLES", "项目复盘与判断", "让结果之外的取舍成为可复用的内容。", articleNotes, "添加项目文章")
    ].join("");
  }

  function timelineEvents() {
    if (!state.content) {
      return [];
    }
    const projectEvents = state.content.projects.map((project) => ({
      id: `project:${project.id}`,
      type: "project",
      targetId: project.id,
      date: project.releaseDate || "",
      typeLabel: `PROJECT / ${project.categoryLabel || CATEGORY_LABELS[project.category] || "项目"}`,
      title: project.title,
      description: project.summary || ""
    }));
    const noteEvents = state.content.notes.map((note) => ({
      id: `note:${note.id}`,
      type: "note",
      targetId: note.id,
      date: note.date || "",
      typeLabel: `NOTE / ${getTopic(note.topicId)?.title || kindLabel(note.kind)}`,
      title: note.title,
      description: note.summary || ""
    }));
    const milestoneEvents = state.content.milestones.map((milestone) => ({
      id: `milestone:${milestone.id}`,
      type: "milestone",
      targetId: milestone.targetId || "",
      date: milestone.date || "",
      typeLabel: "METHOD / 方法节点",
      title: milestone.title,
      description: milestone.description || ""
    }));

    return [...projectEvents, ...noteEvents, ...milestoneEvents]
      .filter((event) => event.date)
      .sort((a, b) => b.date.localeCompare(a.date));
  }

  function timelineEntryMarkup(event) {
    const content = `
      <span class="timeline-type">${escapeHtml(event.typeLabel)}</span>
      <strong>${escapeHtml(event.title)}</strong>
      <small>${escapeHtml(event.description)}</small>
    `;
    if (event.type === "project") {
      return `<button class="timeline-entry" type="button" data-open-project="${escapeHtml(event.targetId)}">${content}</button>`;
    }
    if (event.type === "note") {
      return `<button class="timeline-entry" type="button" data-open-note="${escapeHtml(event.targetId)}">${content}</button>`;
    }
    return `<div class="timeline-entry is-milestone">${content}</div>`;
  }

  function renderMethodTimeline() {
    if (!state.content || !elements.methodTimeline) {
      return;
    }
    const events = timelineEvents();
    const years = new Map();
    events.forEach((event) => {
      const parts = parseDateParts(event.date);
      if (!parts.year) {
        return;
      }
      if (!years.has(parts.year)) {
        years.set(parts.year, new Map());
      }
      const months = years.get(parts.year);
      if (!months.has(parts.month)) {
        months.set(parts.month, []);
      }
      months.get(parts.month).push(event);
    });

    if (!years.size) {
      elements.methodTimeline.innerHTML = `<p class="timeline-empty">还没有时间线内容。进入内容工作台添加第一篇笔记。</p>`;
      return;
    }

    elements.methodTimeline.innerHTML = [...years.entries()].map(([year, months]) => {
      const yearEvents = [...months.values()].flat();
      const projects = yearEvents.filter((event) => event.type === "project").length;
      const notes = yearEvents.filter((event) => event.type === "note").length;
      const monthMarkup = [...months.entries()]
        .sort((a, b) => b[0] - a[0])
        .map(([month, monthEvents]) => `
          <section class="timeline-month">
            <div class="timeline-month-heading">
              <h4>${escapeHtml(MONTH_LABELS[month - 1] || `${month} 月`)}</h4>
              <span>${monthEvents.length} 条记录</span>
            </div>
            <ol class="timeline-month-list">
              ${monthEvents.map((event) => `
                <li>
                  <span class="timeline-date">${escapeHtml(formatShortDate(event.date))}</span>
                  ${timelineEntryMarkup(event)}
                </li>
              `).join("")}
            </ol>
          </section>
        `).join("");

      return `
        <div class="timeline-year-group">
          <div class="timeline-year-heading">
            <strong>${escapeHtml(year)}</strong>
            <span>${projects} 个项目 · ${notes} 篇笔记</span>
          </div>
          <div class="timeline-months">${monthMarkup}</div>
        </div>
      `;
    }).join("");
  }

  function renderAll() {
    if (!state.content) {
      return;
    }
    renderHero();
    renderProjects();
    renderTopics();
    renderCollections();
    renderMethodTimeline();
    populateTopicSelects();
    renderAuthoringState();
    renderIcons();
  }

  function renderInlineMarkdown(value) {
    let text = escapeHtml(value);
    text = text.replace(/`([^`]+)`/g, "<code>$1</code>");
    text = text.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    text = text.replace(/__([^_]+)__/g, "<strong>$1</strong>");
    text = text.replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>");
    text = text.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;([^&]*)&quot;)?\)/g, (match, alt, url, title) => {
      const safe = safeUrl(url.replaceAll("&amp;", "&"));
      if (!safe) {
        return alt;
      }
      return `<img src="${escapeHtml(safe)}" alt="${alt}"${title ? ` title="${title}"` : ""} loading="lazy">`;
    });
    text = text.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+&quot;([^&]*)&quot;)?\)/g, (match, label, url, title) => {
      const safe = safeUrl(url.replaceAll("&amp;", "&"));
      if (!safe) {
        return label;
      }
      return `<a href="${escapeHtml(safe)}" target="_blank" rel="noreferrer"${title ? ` title="${title}"` : ""}>${label}</a>`;
    });
    return text;
  }

  function renderMarkdown(markdown) {
    const source = String(markdown || "").replace(/\r\n/g, "\n").trim();
    if (!source) {
      return `<p class="markdown-empty">还没有正文。</p>`;
    }

    const codeBlocks = [];
    const prepared = source.replace(/```([\w-]*)\n([\s\S]*?)```/g, (match, language, code) => {
      const index = codeBlocks.length;
      codeBlocks.push({ language, code });
      return `@@CODE_BLOCK_${index}@@`;
    });

    const lines = prepared.split("\n");
    const output = [];
    let paragraph = [];
    let listType = "";
    let quoteLines = [];

    const flushParagraph = () => {
      if (paragraph.length) {
        output.push(`<p>${paragraph.map(renderInlineMarkdown).join("<br>")}</p>`);
        paragraph = [];
      }
    };
    const closeList = () => {
      if (listType) {
        output.push(`</${listType}>`);
        listType = "";
      }
    };
    const flushQuote = () => {
      if (quoteLines.length) {
        output.push(`<blockquote>${quoteLines.map(renderInlineMarkdown).join("<br>")}</blockquote>`);
        quoteLines = [];
      }
    };

    lines.forEach((rawLine) => {
      const line = rawLine.trimEnd();
      const codeMatch = line.match(/^@@CODE_BLOCK_(\d+)@@$/);
      if (codeMatch) {
        flushParagraph();
        closeList();
        flushQuote();
        const block = codeBlocks[Number(codeMatch[1])];
        output.push(`<pre><code${block.language ? ` data-language="${escapeHtml(block.language)}"` : ""}>${escapeHtml(block.code.trimEnd())}</code></pre>`);
        return;
      }

      if (!line.trim()) {
        flushParagraph();
        closeList();
        flushQuote();
        return;
      }

      const heading = line.match(/^(#{1,6})\s+(.+)$/);
      if (heading) {
        flushParagraph();
        closeList();
        flushQuote();
        const level = Math.min(4, heading[1].length);
        output.push(`<h${level}>${renderInlineMarkdown(heading[2])}</h${level}>`);
        return;
      }

      if (/^([-*_])\1{2,}$/.test(line.trim())) {
        flushParagraph();
        closeList();
        flushQuote();
        output.push("<hr>");
        return;
      }

      if (line.startsWith(">")) {
        flushParagraph();
        closeList();
        quoteLines.push(line.replace(/^>\s?/, ""));
        return;
      }

      flushQuote();
      const unordered = line.match(/^[-*+]\s+(.+)$/);
      const ordered = line.match(/^\d+\.\s+(.+)$/);
      if (unordered || ordered) {
        flushParagraph();
        const nextType = unordered ? "ul" : "ol";
        if (listType !== nextType) {
          closeList();
          output.push(`<${nextType}>`);
          listType = nextType;
        }
        output.push(`<li>${renderInlineMarkdown((unordered || ordered)[1])}</li>`);
        return;
      }

      closeList();
      paragraph.push(line);
    });

    flushParagraph();
    closeList();
    flushQuote();
    return output.join("");
  }

  function stripMarkdown(markdown, length = 160) {
    const text = String(markdown || "")
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/!\[[^\]]*\]\([^)]+\)/g, " ")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/[#>*_`~-]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    return text.length > length ? `${text.slice(0, length)}…` : text;
  }

  function projectDialogMarkup(project) {
    const image = safeUrl(project.image, "assets/hero-garden.png");
    const tags = Array.isArray(project.tags) ? project.tags : [];
    const stack = Array.isArray(project.stack) ? project.stack : [];
    const highlights = Array.isArray(project.highlights) ? project.highlights : [];
    const demoUrl = safeUrl(project.demoUrl);
    const docUrl = safeUrl(project.docUrl);
    const codeUrl = safeUrl(project.codeUrl);

    return `
      <p class="eyebrow">${escapeHtml(project.categoryLabel || project.category)} · ${escapeHtml(project.year || "")}</p>
      <div class="dialog-project-hero">
        <div>
          <h2 id="project-dialog-title">${escapeHtml(project.title)}</h2>
          <p class="project-kicker">${escapeHtml(project.subtitle || "")}</p>
        </div>
        <p>${escapeHtml(project.summary || "")}</p>
      </div>
      <img class="dialog-project-image" src="${escapeHtml(image)}" alt="${escapeHtml(project.imageAlt || project.title)}">
      <div class="dialog-project-body">
        <div>
          <section class="dialog-section">
            <h3>为什么做</h3>
            <p>${escapeHtml(project.description || "")}</p>
          </section>
          <section class="dialog-section">
            <h3>关键判断</h3>
            <ul class="dialog-highlights">
              ${highlights.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}
            </ul>
          </section>
          ${socialPanelMarkup("project", project.id)}
        </div>
        <aside class="dialog-sidebar">
          <h3>TECH STACK</h3>
          <div class="tag-list">${stack.map((item) => `<span>${escapeHtml(item)}</span>`).join("")}</div>
          <h3>PROJECT LINKS</h3>
          <div class="dialog-links">
            ${demoUrl ? `<a href="${escapeHtml(demoUrl)}"><i data-lucide="external-link" aria-hidden="true"></i>打开实际示例</a>` : ""}
            ${docUrl ? `<a href="${escapeHtml(docUrl)}"><i data-lucide="file-text" aria-hidden="true"></i>查阅项目文档</a>` : ""}
            ${codeUrl ? `<a href="${escapeHtml(codeUrl)}"><i data-lucide="code-2" aria-hidden="true"></i>查看核心代码</a>` : ""}
          </div>
          <h3>TOPICS</h3>
          <div class="tag-list">${tags.map((tag) => `<span>${escapeHtml(tag)}</span>`).join("")}</div>
          ${state.isAdmin ? `<button class="dialog-admin-button" type="button" data-edit-project="${escapeHtml(project.id)}"><i data-lucide="pen-line" aria-hidden="true"></i>编辑这个项目</button>` : ""}
        </aside>
      </div>
    `;
  }

  function socialPanelMarkup(type, id) {
    const comments = targetComments(type, id);
    const liked = localStorage.getItem(`mingyue-liked-${type}-${id}`) === "true";
    const visitorName = escapeHtml(localStorage.getItem(VISITOR_NAME_KEY) || "");
    return `
      <section class="social-panel" data-social-target="${escapeHtml(targetKey(type, id))}">
        <div class="social-panel-head">
          <div>
            <p class="eyebrow">Public Response</p>
            <h3>评价与协作</h3>
          </div>
          <div class="social-stats">
            <button type="button" class="social-like${liked ? " is-liked" : ""}" data-like-type="${escapeHtml(type)}" data-like-id="${escapeHtml(id)}">
              <i data-lucide="heart" aria-hidden="true"></i>
              <span data-like-count="${escapeHtml(targetKey(type, id))}">${likeCount(type, id)}</span>
            </button>
            <span>${escapeHtml(ratingText(type, id))}</span>
          </div>
        </div>
        <div class="social-columns">
          <form class="review-form" data-review-form data-target-type="${escapeHtml(type)}" data-target-id="${escapeHtml(id)}">
            <label>
              <span>称呼</span>
              <input name="name" type="text" maxlength="40" value="${visitorName}" required placeholder="怎么称呼你">
            </label>
            <label>
              <span>评分</span>
              <select name="rating">
                <option value="">不评分</option>
                <option value="5">5 星</option>
                <option value="4">4 星</option>
                <option value="3">3 星</option>
                <option value="2">2 星</option>
                <option value="1">1 星</option>
              </select>
            </label>
            <label class="wide">
              <span>评价或反馈</span>
              <textarea name="body" rows="4" maxlength="2000" required placeholder="写下具体、可回应的反馈"></textarea>
            </label>
            <div class="form-actions">
              <button class="button button-primary" type="submit"${state.apiOnline ? "" : " disabled"}>发表评价</button>
              <button class="button button-outline" type="button" data-open-proposal-type="${escapeHtml(type)}" data-open-proposal-id="${escapeHtml(id)}"${state.apiOnline ? "" : " disabled"}>提交修订建议</button>
            </div>
          </form>
          <div class="review-list">
            ${comments.length
              ? comments.slice(0, 5).map(commentMarkup).join("")
              : `<p class="review-empty">还没有公开评价。你可以留下第一条具体反馈。</p>`}
          </div>
        </div>
      </section>
    `;
  }

  function commentMarkup(comment) {
    return `
      <article class="review-item">
        <div>
          <strong>${escapeHtml(comment.name)}</strong>
          <span>${comment.rating ? `${"★".repeat(Number(comment.rating))}${"☆".repeat(5 - Number(comment.rating))}` : "未评分"}</span>
        </div>
        <p>${escapeHtml(comment.body)}</p>
        <time>${escapeHtml(formatDateLabel(String(comment.createdAt || "").slice(0, 10)))}</time>
      </article>
    `;
  }

  function openProject(projectId, trigger) {
    const project = getProject(projectId);
    if (!project) {
      showToast("没有找到这个项目。");
      return;
    }
    elements.projectContent.innerHTML = projectDialogMarkup(project);
    openDialog(elements.projectDialog, trigger);
  }

  function noteDialogMarkup(note) {
    const topic = getTopic(note.topicId);
    const group = getGroup(note.topicId, note.groupId);
    return `
      <article class="note-dialog">
        <p class="eyebrow">${escapeHtml(topic?.title || "笔记")} / ${escapeHtml(group?.title || kindLabel(note.kind))} · ${escapeHtml(formatDateLabel(note.date))}</p>
        <h2 id="note-dialog-title">${escapeHtml(note.title)}</h2>
        <div class="note-meta">
          <span>${escapeHtml(kindLabel(note.kind))}</span>
          <span>${escapeHtml(statusLabel(note.status))}</span>
          ${note.source ? `<span>${escapeHtml(note.source)}</span>` : ""}
          <span>${escapeHtml(note.author || "我心如明月")}</span>
        </div>
        <div class="note-content markdown-body">${renderMarkdown(note.markdown)}</div>
        <div class="tag-list note-tags">${(note.tags || []).map((tag) => `<span>${escapeHtml(tag)}</span>`).join("")}</div>
        ${socialPanelMarkup("note", note.id)}
        ${state.isAdmin ? `<button class="dialog-admin-button" type="button" data-edit-note="${escapeHtml(note.id)}"><i data-lucide="pen-line" aria-hidden="true"></i>编辑这篇笔记</button>` : ""}
      </article>
    `;
  }

  function openNote(noteId, trigger) {
    const note = getNote(noteId);
    if (!note) {
      showToast("没有找到这篇笔记。");
      return;
    }
    elements.noteContent.innerHTML = noteDialogMarkup(note);
    openDialog(elements.noteDialog, trigger);
  }

  function topicDialogMarkup(topic) {
    const notes = visibleNotes().filter((note) => note.topicId === topic.id);
    return `
      <p class="eyebrow">Topic Index · ${notes.length} Notes</p>
      <div class="topic-dialog-head">
        <h2 id="topic-dialog-title">${escapeHtml(topic.title)}</h2>
        <p>${escapeHtml(topic.description || "")}</p>
      </div>
      <div class="topic-dialog-groups">
        ${(topic.groups || []).map((group) => {
          const groupNotes = notes.filter((note) => note.groupId === group.id);
          return `
            <section class="topic-dialog-group">
              <div class="topic-dialog-group-head">
                <h3>${escapeHtml(group.title)}</h3>
                <span>${groupNotes.length} 篇</span>
              </div>
              ${groupNotes.length
                ? groupNotes.map((note) => `
                  <button class="topic-note-item" type="button" data-open-note="${escapeHtml(note.id)}">
                    <span>${escapeHtml(formatDateLabel(note.date))}</span>
                    <strong>${escapeHtml(note.title)}</strong>
                    <small>${escapeHtml(note.summary || stripMarkdown(note.markdown, 100))}</small>
                    <i data-lucide="arrow-up-right" aria-hidden="true"></i>
                  </button>
                `).join("")
                : `<button class="topic-empty-action" type="button" data-open-authoring="notes">为这个分类添加第一篇内容</button>`}
            </section>
          `;
        }).join("")}
      </div>
    `;
  }

  function openTopic(topicId, trigger) {
    const topic = getTopic(topicId);
    if (!topic) {
      showToast("没有找到这个专题。");
      return;
    }
    elements.topicContent.innerHTML = topicDialogMarkup(topic);
    openDialog(elements.topicDialog, trigger);
  }

  function searchableProjectText(project) {
    return [
      project.title,
      project.subtitle,
      project.summary,
      project.description,
      project.categoryLabel,
      ...(project.tags || []),
      ...(project.stack || [])
    ].join(" ").toLowerCase();
  }

  function searchableNoteText(note) {
    return [
      note.title,
      note.summary,
      note.markdown,
      note.source,
      note.author,
      getTopic(note.topicId)?.title,
      ...(note.tags || [])
    ].join(" ").toLowerCase();
  }

  function getSearchResults(query) {
    const normalized = query.trim().toLowerCase();
    if (!normalized || !state.content) {
      return [];
    }

    const projectResults = state.content.projects
      .filter((project) => searchableProjectText(project).includes(normalized))
      .map((project) => ({
        type: "project",
        id: project.id,
        title: project.title,
        summary: project.summary
      }));

    const noteResults = state.content.notes
      .filter((note) => searchableNoteText(note).includes(normalized))
      .map((note) => ({
        type: "note",
        id: note.id,
        title: note.title,
        summary: `${getTopic(note.topicId)?.title || "笔记"} · ${note.summary || ""}`
      }));

    const topicResults = state.content.topics
      .filter((topic) => [topic.title, topic.description, ...(topic.groups || []).map((group) => group.title)].join(" ").toLowerCase().includes(normalized))
      .map((topic) => ({
        type: "topic",
        id: topic.id,
        title: topic.title,
        summary: `${visibleNotes().filter((note) => note.topicId === topic.id).length} 篇笔记 · ${topic.description || ""}`
      }));

    return [...projectResults, ...topicResults, ...noteResults].slice(0, 12);
  }

  function renderSearchResults() {
    const query = elements.searchInput.value.trim();
    state.searchQuery = query;

    if (!query) {
      elements.searchGuide.hidden = false;
      elements.searchResults.innerHTML = "";
      return;
    }

    elements.searchGuide.hidden = true;
    const results = getSearchResults(query);
    if (!results.length) {
      elements.searchResults.innerHTML = `<p class="search-empty">没有找到匹配内容，换一个更具体的关键词试试。</p>`;
      return;
    }

    const typeLabels = { project: "PROJECT", topic: "TOPIC", note: "NOTE" };
    elements.searchResults.innerHTML = results.map((result) => `
      <button class="search-result" type="button" data-search-result-type="${escapeHtml(result.type)}" data-search-result-id="${escapeHtml(result.id)}">
        <span class="search-result-type">${typeLabels[result.type]}</span>
        <span class="search-result-copy">
          <strong>${escapeHtml(result.title)}</strong>
          <small>${escapeHtml(result.summary)}</small>
        </span>
        <i data-lucide="arrow-up-right" aria-hidden="true"></i>
      </button>
    `).join("");
    renderIcons();
  }

  function openSearch(trigger) {
    elements.searchInput.value = "";
    state.searchQuery = "";
    elements.searchGuide.hidden = false;
    elements.searchResults.innerHTML = "";
    openDialog(elements.searchDialog, trigger);
    window.requestAnimationFrame(() => elements.searchInput.focus());
  }

  function openSearchResult(type, id, trigger) {
    closeDialog(elements.searchDialog);
    window.setTimeout(() => {
      if (type === "project") {
        openProject(id, trigger);
      } else if (type === "topic") {
        openTopic(id, trigger);
      } else {
        openNote(id, trigger);
      }
    }, 20);
  }

  function toggleMobileNav(force) {
    const isOpen = typeof force === "boolean"
      ? force
      : elements.mobileNav.hidden;
    elements.mobileNav.hidden = !isOpen;
    elements.menuTrigger.setAttribute("aria-expanded", String(isOpen));
    elements.menuTrigger.setAttribute("aria-label", isOpen ? "关闭导航" : "打开导航");
  }

  function closeMobileNav() {
    toggleMobileNav(false);
  }

  function updateHeaderState() {
    elements.header.classList.toggle("is-scrolled", window.scrollY > 8);
  }

  function setupNavigationObserver() {
    if (!("IntersectionObserver" in window)) {
      return;
    }
    const navLinks = [...document.querySelectorAll("[data-nav-target]")];
    const sections = ["projects", "knowledge", "method", "about"]
      .map((id) => document.getElementById(id))
      .filter(Boolean);

    const observer = new IntersectionObserver((entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
      if (!visible.length) {
        return;
      }
      const activeId = visible[0].target.id;
      navLinks.forEach((link) => {
        if (link.dataset.navTarget === activeId) {
          link.setAttribute("aria-current", "page");
        } else {
          link.removeAttribute("aria-current");
        }
      });
    }, {
      rootMargin: "-26% 0px -56% 0px",
      threshold: [0, 0.15, 0.35]
    });

    sections.forEach((section) => observer.observe(section));
  }

  function observeReveals(root = document) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) {
      return;
    }

    document.documentElement.classList.add("is-enhanced");
    if (!state.revealObserver) {
      state.revealObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            state.revealObserver.unobserve(entry.target);
          }
        });
      }, {
        rootMargin: "0px 0px -24px 0px",
        threshold: 0.04
      });
    }

    root.querySelectorAll("[data-reveal]:not(.is-visible)").forEach((element) => {
      state.revealObserver.observe(element);
    });
  }

  async function verifyAdmin(token, quiet = false) {
    try {
      await apiRequest("/api/admin/verify", {
        method: "POST",
        token
      });
      state.adminToken = token;
      state.isAdmin = true;
      sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
      if (!quiet) {
        await loadAdminSocial();
        renderAuthoringState();
        renderAdminLists();
        showToast("已进入内容工作台。");
      }
      return true;
    } catch (error) {
      state.isAdmin = false;
      if (!quiet) {
        showFormMessage(elements.loginMessage, error.message || "令牌无效", true);
      }
      return false;
    }
  }

  async function loadAdminSocial() {
    if (!state.isAdmin) {
      return;
    }
    try {
      state.socialAdmin = await apiRequest("/api/admin/social");
      renderCollaborationAdmin();
    } catch (error) {
      console.warn("无法读取协作数据", error);
    }
  }

  function openAuthoring(tab = "notes", trigger) {
    state.activeAuthoringTab = tab;
    setAuthoringTab(tab);
    renderAuthoringState();
    openDialog(elements.authoringDialog, trigger);
    if (!state.isAdmin) {
      window.requestAnimationFrame(() => elements.adminTokenInput.focus());
    } else if (state.isAdmin) {
      if (!state.editingNoteId) {
        resetNoteEditor();
      }
      if (!state.editingProjectId) {
        resetProjectEditor();
      }
      loadAdminSocial();
    }
  }

  function renderAuthoringState() {
    const authenticated = Boolean(state.isAdmin);
    elements.authoringLogin.hidden = authenticated;
    elements.authoringApp.hidden = !authenticated;
    elements.logoutButton.hidden = !authenticated;
    elements.authoringStatus.textContent = authenticated ? "已连接服务端内容库" : (state.apiOnline ? "等待管理令牌" : "内容服务未连接");
    if (authenticated) {
      populateTopicSelects();
      renderAdminLists();
    }
  }

  function setAuthoringTab(tab) {
    state.activeAuthoringTab = tab;
    document.querySelectorAll("[data-authoring-tab]").forEach((button) => {
      button.classList.toggle("is-active", button.dataset.authoringTab === tab);
    });
    document.querySelectorAll("[data-authoring-panel]").forEach((panel) => {
      const active = panel.dataset.authoringPanel === tab;
      panel.classList.toggle("is-active", active);
      panel.hidden = !active;
    });
    if (tab === "collaboration" && state.isAdmin) {
      loadAdminSocial();
    }
  }

  function populateTopicSelects() {
    if (!state.content || !elements.noteTopicSelect) {
      return;
    }
    const currentTopic = elements.noteTopicSelect.value || sortedTopics()[0]?.id || "";
    elements.noteTopicSelect.innerHTML = sortedTopics()
      .map((topic) => `<option value="${escapeHtml(topic.id)}">${escapeHtml(topic.title)}</option>`)
      .join("");
    elements.noteTopicSelect.value = currentTopic;
    populateGroupSelect(currentTopic, elements.noteGroupSelect.value);
  }

  function populateGroupSelect(topicId, selectedGroup) {
    const topic = getTopic(topicId);
    elements.noteGroupSelect.innerHTML = (topic?.groups || [])
      .map((group) => `<option value="${escapeHtml(group.id)}">${escapeHtml(group.title)}</option>`)
      .join("");
    if (selectedGroup && (topic?.groups || []).some((group) => group.id === selectedGroup)) {
      elements.noteGroupSelect.value = selectedGroup;
    }
  }

  function noteStatusClass(status) {
    return `status-${status || "growing"}`;
  }

  function renderAdminLists() {
    if (!state.isAdmin || !state.content) {
      return;
    }
    const currentNote = state.editingNoteId;
    const currentProject = state.editingProjectId;
    elements.noteAdminList.innerHTML = visibleNotes().map((note) => `
      <button class="authoring-list-item${note.id === currentNote ? " is-active" : ""}" type="button" data-edit-note="${escapeHtml(note.id)}">
        <span class="${noteStatusClass(note.status)}">${escapeHtml(statusLabel(note.status))}</span>
        <strong>${escapeHtml(note.title)}</strong>
        <small>${escapeHtml(getTopic(note.topicId)?.title || "笔记")} · ${escapeHtml(note.date || "")}</small>
      </button>
    `).join("") || `<p class="authoring-empty">还没有笔记。</p>`;

    elements.projectAdminList.innerHTML = sortedProjects().map((project, index) => `
      <div class="authoring-project-item${project.id === currentProject ? " is-active" : ""}">
        <button class="authoring-list-item" type="button" data-edit-project="${escapeHtml(project.id)}">
          <span>${String(index + 1).padStart(2, "0")}</span>
          <strong>${escapeHtml(project.title)}</strong>
          <small>${escapeHtml(project.categoryLabel || CATEGORY_LABELS[project.category] || "")}</small>
        </button>
        <div class="order-buttons">
          <button type="button" data-move-project="${escapeHtml(project.id)}" data-direction="up" aria-label="上移 ${escapeHtml(project.title)}"><i data-lucide="chevron-up" aria-hidden="true"></i></button>
          <button type="button" data-move-project="${escapeHtml(project.id)}" data-direction="down" aria-label="下移 ${escapeHtml(project.title)}"><i data-lucide="chevron-down" aria-hidden="true"></i></button>
        </div>
      </div>
    `).join("") || `<p class="authoring-empty">还没有项目。</p>`;

    renderCollaborationAdmin();
    renderIcons();
  }

  function renderCollaborationAdmin() {
    if (!state.isAdmin || !elements.proposalAdminList) {
      return;
    }
    const proposals = [...(state.socialAdmin.proposals || [])]
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const comments = [...(state.socialAdmin.comments || [])]
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

    elements.proposalAdminList.innerHTML = proposals.length
      ? proposals.map((proposal) => {
        const target = proposal.targetType === "project"
          ? getProject(proposal.targetId)
          : getNote(proposal.targetId);
        return `
          <article class="admin-feed-item">
            <div class="feed-meta">
              <span class="feed-status ${escapeHtml(proposal.status)}">${proposal.status === "pending" ? "待处理" : proposal.status === "accepted" ? "已采纳" : "已拒绝"}</span>
              <time>${escapeHtml(formatDateLabel(String(proposal.createdAt).slice(0, 10)))}</time>
            </div>
            <h4>${escapeHtml(target?.title || proposal.targetId)}</h4>
            <p><strong>${escapeHtml(proposal.name)}：</strong>${escapeHtml(proposal.body)}</p>
            ${proposal.proposedMarkdown ? `<pre>${escapeHtml(proposal.proposedMarkdown)}</pre>` : ""}
            <div class="feed-actions">
              ${proposal.proposedMarkdown ? `<button type="button" data-use-proposal="${escapeHtml(proposal.id)}">载入笔记编辑器</button>` : ""}
              ${proposal.status === "pending" ? `
                <button type="button" data-proposal-status="accepted" data-proposal-id="${escapeHtml(proposal.id)}">标记采纳</button>
                <button type="button" data-proposal-status="rejected" data-proposal-id="${escapeHtml(proposal.id)}">拒绝</button>
              ` : ""}
            </div>
          </article>
        `;
      }).join("")
      : `<p class="authoring-empty">还没有协作建议。</p>`;

    elements.commentAdminList.innerHTML = comments.length
      ? comments.map((comment) => {
        const target = comment.targetType === "project"
          ? getProject(comment.targetId)
          : getNote(comment.targetId);
        return `
          <article class="admin-feed-item">
            <div class="feed-meta">
              <span class="feed-status ${comment.status === "hidden" ? "rejected" : "accepted"}">${comment.status === "hidden" ? "已隐藏" : "公开"}</span>
              <time>${escapeHtml(formatDateLabel(String(comment.createdAt).slice(0, 10)))}</time>
            </div>
            <h4>${escapeHtml(target?.title || comment.targetId)}</h4>
            <p><strong>${escapeHtml(comment.name)}：</strong>${escapeHtml(comment.body)}</p>
            <div class="feed-actions">
              <button type="button" data-comment-status="${comment.status === "hidden" ? "approved" : "hidden"}" data-comment-id="${escapeHtml(comment.id)}">${comment.status === "hidden" ? "恢复公开" : "隐藏评价"}</button>
            </div>
          </article>
        `;
      }).join("")
      : `<p class="authoring-empty">还没有公开评价。</p>`;
    renderIcons();
  }

  function resetNoteEditor(note = null) {
    const form = elements.noteEditorForm;
    form.reset();
    state.editingNoteId = note?.id || null;
    elements.noteEditorHeading.textContent = note ? "编辑笔记" : "新建笔记";
    if (note) {
      Object.entries({
        id: note.id,
        title: note.title,
        topicId: note.topicId,
        groupId: note.groupId,
        kind: note.kind || "article",
        status: note.status || "growing",
        date: note.date || todayValue(),
        author: note.author || "我心如明月",
        source: note.source || "",
        tags: (note.tags || []).join("，"),
        summary: note.summary || "",
        markdown: note.markdown || ""
      }).forEach(([key, value]) => {
        if (form.elements[key]) {
          form.elements[key].value = value;
        }
      });
    } else {
      form.elements.date.value = todayValue();
      form.elements.author.value = "我心如明月";
      form.elements.topicId.value = sortedTopics()[0]?.id || "";
      populateGroupSelect(form.elements.topicId.value);
    }
    elements.notePreview.innerHTML = renderMarkdown(form.elements.markdown.value);
    showFormMessage(elements.noteEditorMessage, "");
    renderAdminLists();
  }

  function editNote(noteId) {
    const note = getNote(noteId);
    if (!note) {
      return;
    }
    closeDialog(elements.noteDialog);
    openAuthoring("notes");
    setAuthoringTab("notes");
    resetNoteEditor(note);
    state.editingNoteId = noteId;
  }

  function resetProjectEditor(project = null) {
    const form = elements.projectEditorForm;
    form.reset();
    state.editingProjectId = project?.id || null;
    elements.projectEditorHeading.textContent = project ? "编辑项目" : "新建项目";
    if (project) {
      Object.entries({
        id: project.id,
        title: project.title,
        subtitle: project.subtitle,
        year: project.year,
        releaseDate: project.releaseDate,
        order: project.order,
        category: project.category,
        categoryLabel: project.categoryLabel,
        summary: project.summary,
        description: project.description,
        image: project.image,
        imageAlt: project.imageAlt,
        demoUrl: project.demoUrl,
        docUrl: project.docUrl,
        codeUrl: project.codeUrl,
        tags: (project.tags || []).join("，"),
        stack: (project.stack || []).join("，"),
        highlights: (project.highlights || []).join("\n")
      }).forEach(([key, value]) => {
        if (form.elements[key]) {
          form.elements[key].value = value ?? "";
        }
      });
    } else {
      form.elements.year.value = String(new Date().getFullYear());
      form.elements.releaseDate.value = todayValue();
      form.elements.order.value = String((state.content?.projects.length || 0) + 1);
      form.elements.category.value = "product";
      form.elements.categoryLabel.value = "产品 / 新项目";
      form.elements.image.value = "assets/hero-garden.png";
      form.elements.imageAlt.value = "项目界面";
    }
    showFormMessage(elements.projectEditorMessage, "");
    renderAdminLists();
  }

  function editProject(projectId) {
    const project = getProject(projectId);
    if (!project) {
      return;
    }
    closeDialog(elements.projectDialog);
    openAuthoring("projects");
    setAuthoringTab("projects");
    resetProjectEditor(project);
    state.editingProjectId = projectId;
  }

  async function saveContent(message = "内容已保存。") {
    if (!state.content || !state.isAdmin) {
      throw new Error("请先进入内容工作台");
    }
    const saved = await apiRequest("/api/admin/content", {
      method: "PUT",
      body: JSON.stringify(state.content)
    });
    state.content = normalizeContent(saved);
    renderAll();
    showToast(message);
  }

  async function saveNoteEditor(event) {
    event.preventDefault();
    const form = elements.noteEditorForm;
    const values = new FormData(form);
    const topicId = String(values.get("topicId") || "");
    const groupId = String(values.get("groupId") || "");
    const title = String(values.get("title") || "").trim();
    const markdown = String(values.get("markdown") || "").trim();
    if (!title || !topicId || !groupId || !markdown) {
      showFormMessage(elements.noteEditorMessage, "标题、专题、分类和正文不能为空。", true);
      return;
    }

    const existing = getNote(state.editingNoteId);
    const note = {
      id: existing?.id || uid("note"),
      title,
      date: String(values.get("date") || todayValue()),
      topicId,
      groupId,
      kind: String(values.get("kind") || "article"),
      status: String(values.get("status") || "growing"),
      author: String(values.get("author") || "我心如明月").trim(),
      source: String(values.get("source") || "").trim(),
      summary: String(values.get("summary") || "").trim() || stripMarkdown(markdown, 180),
      tags: splitList(values.get("tags")),
      markdown
    };

    if (existing) {
      state.content.notes = state.content.notes.map((item) => item.id === existing.id ? note : item);
    } else {
      state.content.notes.unshift(note);
    }

    try {
      await saveContent("笔记已保存并更新到专区和时间线。");
      resetNoteEditor(note);
    } catch (error) {
      showFormMessage(elements.noteEditorMessage, error.message, true);
    }
  }

  async function deleteCurrentNote() {
    const note = getNote(state.editingNoteId);
    if (!note || !window.confirm(`确定删除「${note.title}」吗？`)) {
      return;
    }
    state.content.notes = state.content.notes.filter((item) => item.id !== note.id);
    try {
      await saveContent("笔记已删除。");
      resetNoteEditor();
    } catch (error) {
      showFormMessage(elements.noteEditorMessage, error.message, true);
    }
  }

  async function saveProjectEditor(event) {
    event.preventDefault();
    const form = elements.projectEditorForm;
    const values = new FormData(form);
    const title = String(values.get("title") || "").trim();
    if (!title) {
      showFormMessage(elements.projectEditorMessage, "项目名称不能为空。", true);
      return;
    }

    const existing = getProject(state.editingProjectId);
    const project = {
      id: existing?.id || uid("project"),
      title,
      subtitle: String(values.get("subtitle") || "").trim(),
      year: String(values.get("year") || "").trim(),
      releaseDate: String(values.get("releaseDate") || ""),
      order: Number(values.get("order")) || state.content.projects.length + 1,
      category: String(values.get("category") || "product"),
      categoryLabel: String(values.get("categoryLabel") || "").trim(),
      summary: String(values.get("summary") || "").trim(),
      description: String(values.get("description") || "").trim(),
      image: String(values.get("image") || "").trim(),
      imageAlt: String(values.get("imageAlt") || "").trim(),
      demoUrl: String(values.get("demoUrl") || "").trim(),
      docUrl: String(values.get("docUrl") || "").trim(),
      codeUrl: String(values.get("codeUrl") || "").trim(),
      tags: splitList(values.get("tags")),
      stack: splitList(values.get("stack")),
      highlights: String(values.get("highlights") || "").split("\n").map((line) => line.trim()).filter(Boolean)
    };

    if (existing) {
      state.content.projects = state.content.projects.map((item) => item.id === existing.id ? project : item);
    } else {
      state.content.projects.push(project);
    }

    try {
      await saveContent("项目与排布已保存。");
      resetProjectEditor(project);
    } catch (error) {
      showFormMessage(elements.projectEditorMessage, error.message, true);
    }
  }

  async function deleteCurrentProject() {
    const project = getProject(state.editingProjectId);
    if (!project || !window.confirm(`确定删除「${project.title}」吗？`)) {
      return;
    }
    state.content.projects = state.content.projects.filter((item) => item.id !== project.id);
    try {
      await saveContent("项目已删除。");
      resetProjectEditor();
    } catch (error) {
      showFormMessage(elements.projectEditorMessage, error.message, true);
    }
  }

  async function moveProject(projectId, direction) {
    const projects = sortedProjects();
    const index = projects.findIndex((project) => project.id === projectId);
    if (index < 0) {
      return;
    }
    const nextIndex = direction === "up" ? index - 1 : index + 1;
    if (nextIndex < 0 || nextIndex >= projects.length) {
      return;
    }
    [projects[index], projects[nextIndex]] = [projects[nextIndex], projects[index]];
    projects.forEach((project, orderIndex) => {
      const original = getProject(project.id);
      original.order = orderIndex + 1;
    });
    try {
      await saveContent("项目顺序已更新。");
      resetProjectEditor(getProject(projectId));
    } catch (error) {
      showToast(error.message);
    }
  }

  function parseMarkdownUpload(text, fileName) {
    const normalized = String(text || "").replace(/\r\n/g, "\n");
    const frontmatterMatch = normalized.match(/^---\n([\s\S]*?)\n---\n?/);
    const metadata = {};
    let markdown = normalized;

    if (frontmatterMatch) {
      markdown = normalized.slice(frontmatterMatch[0].length);
      frontmatterMatch[1].split("\n").forEach((line) => {
        const separator = line.indexOf(":");
        if (separator > 0) {
          const key = line.slice(0, separator).trim();
          const value = line.slice(separator + 1).trim().replace(/^["']|["']$/g, "");
          metadata[key] = value;
        }
      });
    }

    const heading = markdown.match(/^#\s+(.+)$/m);
    const title = metadata.title
      || heading?.[1]
      || fileName.replace(/\.(md|markdown|txt)$/i, "");
    const withoutTitle = heading ? markdown.replace(/^#\s+.+\n?/, "") : markdown;
    return {
      title,
      date: metadata.date || todayValue(),
      tags: metadata.tags ? splitList(metadata.tags) : [],
      source: metadata.source || "",
      status: metadata.status || "seedling",
      kind: metadata.kind || "article",
      summary: metadata.summary || stripMarkdown(withoutTitle, 180),
      markdown: withoutTitle.trim()
    };
  }

  async function handleMarkdownUpload(file) {
    if (!file) {
      return;
    }
    const parsed = parseMarkdownUpload(await file.text(), file.name);
    const form = elements.noteEditorForm;
    form.elements.title.value = parsed.title;
    form.elements.date.value = parsed.date;
    form.elements.tags.value = parsed.tags.join("，");
    form.elements.source.value = parsed.source;
    form.elements.status.value = parsed.status;
    form.elements.kind.value = parsed.kind;
    form.elements.summary.value = parsed.summary;
    form.elements.markdown.value = parsed.markdown;
    elements.notePreview.innerHTML = renderMarkdown(parsed.markdown);
    showFormMessage(elements.noteEditorMessage, `已载入 ${file.name}，确认专题与分类后保存。`);
    elements.markdownUpload.value = "";
  }

  function openProposal(type, id, trigger) {
    const target = type === "project" ? getProject(id) : getNote(id);
    if (!target) {
      showToast("没有找到协作目标。");
      return;
    }
    state.pendingProposalTarget = { type, id };
    elements.proposalForm.reset();
    elements.proposalForm.elements.targetType.value = type;
    elements.proposalForm.elements.targetId.value = id;
    elements.proposalForm.elements.name.value = localStorage.getItem(VISITOR_NAME_KEY) || "";
    elements.proposalTargetName.textContent = `目标：${target.title}`;
    openDialog(elements.proposalDialog, trigger);
    window.requestAnimationFrame(() => elements.proposalForm.elements.name.focus());
  }

  async function submitReview(form) {
    if (!state.apiOnline) {
      showToast("评价服务未连接，请通过服务器访问。");
      return;
    }
    const values = new FormData(form);
    const name = String(values.get("name") || "").trim();
    const body = String(values.get("body") || "").trim();
    if (!name || body.length < 2) {
      showToast("请填写称呼和具体反馈。");
      return;
    }
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      await apiRequest("/api/comments", {
        method: "POST",
        body: JSON.stringify({
          targetType: form.dataset.targetType,
          targetId: form.dataset.targetId,
          name,
          body,
          rating: values.get("rating") || null
        })
      });
      localStorage.setItem(VISITOR_NAME_KEY, name);
      await refreshSocial();
      const type = form.dataset.targetType;
      const id = form.dataset.targetId;
      if (type === "project") {
        openProject(id);
      } else {
        openNote(id);
      }
      showToast("评价已发布。");
    } catch (error) {
      showToast(error.message);
    } finally {
      button.disabled = false;
    }
  }

  async function submitProposal(event) {
    event.preventDefault();
    const form = elements.proposalForm;
    const values = new FormData(form);
    const name = String(values.get("name") || "").trim();
    const body = String(values.get("body") || "").trim();
    if (!state.apiOnline) {
      showToast("协作服务未连接，请通过服务器访问。");
      return;
    }
    try {
      await apiRequest("/api/proposals", {
        method: "POST",
        body: JSON.stringify({
          targetType: values.get("targetType"),
          targetId: values.get("targetId"),
          name,
          body,
          proposedMarkdown: values.get("proposedMarkdown")
        })
      });
      localStorage.setItem(VISITOR_NAME_KEY, name);
      closeDialog(elements.proposalDialog);
      showToast("修订建议已提交，等待站主处理。");
    } catch (error) {
      showToast(error.message);
    }
  }

  async function likeTarget(type, id, button) {
    if (!state.apiOnline) {
      showToast("点赞服务未连接，请通过服务器访问。");
      return;
    }
    if (localStorage.getItem(`mingyue-liked-${type}-${id}`) === "true") {
      showToast("你已经点过赞了。");
      return;
    }
    button.disabled = true;
    try {
      const result = await apiRequest("/api/likes", {
        method: "POST",
        body: JSON.stringify({
          targetType: type,
          targetId: id,
          clientId: clientId()
        })
      });
      localStorage.setItem(`mingyue-liked-${type}-${id}`, "true");
      document.querySelectorAll(`[data-like-type="${type}"][data-like-id="${id}"]`).forEach((item) => item.classList.add("is-liked"));
      document.querySelectorAll(`[data-like-count="${targetKey(type, id)}"]`).forEach((count) => {
        count.textContent = String(result.count);
      });
      showToast("感谢你的回应。");
    } catch (error) {
      showToast(error.message);
    } finally {
      button.disabled = false;
    }
  }

  async function handleProposalStatus(id, status) {
    try {
      await apiRequest(`/api/admin/proposals/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      });
      await loadAdminSocial();
      showToast(status === "accepted" ? "已标记为采纳。" : "已拒绝建议。");
    } catch (error) {
      showToast(error.message);
    }
  }

  async function handleCommentStatus(id, status) {
    try {
      await apiRequest(`/api/admin/comments/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      });
      await loadAdminSocial();
      await refreshSocial();
      showToast(status === "hidden" ? "评价已隐藏。" : "评价已恢复公开。");
    } catch (error) {
      showToast(error.message);
    }
  }

  function useProposal(proposalId) {
    const proposal = (state.socialAdmin.proposals || []).find((item) => item.id === proposalId);
    if (!proposal) {
      return;
    }
    const target = proposal.targetType === "project"
      ? getProject(proposal.targetId)
      : getNote(proposal.targetId);
    const targetNote = proposal.targetType === "note" ? getNote(proposal.targetId) : null;
    const topicId = targetNote?.topicId || "content-production";
    const groupId = targetNote?.groupId || "content-articles";
    resetNoteEditor({
      title: `协作修订：${target?.title || "未命名内容"}`,
      date: todayValue(),
      topicId,
      groupId,
      kind: "article",
      status: "seedling",
      author: proposal.name,
      source: "协作建议",
      summary: proposal.body,
      tags: ["协作", "修订"],
      markdown: proposal.proposedMarkdown || `## 协作说明\n\n${proposal.body}\n\n## 建议补充\n\n`
    });
    setAuthoringTab("notes");
    showFormMessage(elements.noteEditorMessage, "协作建议已载入为新笔记草稿，保存前请校对。");
  }

  function exportContent() {
    if (!state.content) {
      return;
    }
    const blob = new Blob([JSON.stringify(state.content, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `mingyue-garden-content-${todayValue()}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast("内容 JSON 已导出。");
  }

  async function importContentFromTextarea() {
    try {
      const parsed = JSON.parse(elements.contentImport.value);
      if (!Array.isArray(parsed.topics) || !Array.isArray(parsed.projects) || !Array.isArray(parsed.notes)) {
        throw new Error("JSON 缺少 topics、projects 或 notes");
      }
      state.content = normalizeContent(parsed);
      await saveContent("导入内容已保存。");
      elements.contentImport.value = "";
    } catch (error) {
      showToast(`导入失败：${error.message}`);
    }
  }

  async function handleAdminLogin(event) {
    event.preventDefault();
    const token = elements.adminTokenInput.value.trim();
    if (!token) {
      return;
    }
    showFormMessage(elements.loginMessage, "正在验证…");
    const verified = await verifyAdmin(token);
    if (verified) {
      elements.adminTokenInput.value = "";
      showFormMessage(elements.loginMessage, "");
    }
  }

  function logoutAdmin() {
    state.isAdmin = false;
    state.adminToken = "";
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    renderAuthoringState();
    showToast("已退出管理。");
  }

  async function handleDocumentSubmit(event) {
    const form = event.target;
    if (form === elements.adminLoginForm) {
      await handleAdminLogin(event);
      return;
    }
    if (form === elements.noteEditorForm) {
      await saveNoteEditor(event);
      return;
    }
    if (form === elements.projectEditorForm) {
      await saveProjectEditor(event);
      return;
    }
    if (form.matches("[data-review-form]")) {
      event.preventDefault();
      await submitReview(form);
      return;
    }
    if (form === elements.proposalForm) {
      await submitProposal(event);
    }
  }

  async function handleDocumentClick(event) {
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }

    const filterButton = target.closest("[data-project-filter]");
    if (filterButton) {
      applyProjectFilter(filterButton.dataset.projectFilter);
      return;
    }

    const authoringButton = target.closest("[data-open-authoring]");
    if (authoringButton) {
      openAuthoring(authoringButton.dataset.openAuthoring || "notes", authoringButton);
      return;
    }

    if (target.closest("#manage-trigger")) {
      openAuthoring("notes", target.closest("#manage-trigger"));
      return;
    }

    const searchButton = target.closest("[data-open-search]");
    if (searchButton) {
      openSearch(searchButton);
      return;
    }

    if (target.closest("#search-trigger")) {
      openSearch(target.closest("#search-trigger"));
      return;
    }

    const projectButton = target.closest("[data-open-project]");
    if (projectButton) {
      openProject(projectButton.dataset.openProject, projectButton);
      return;
    }

    const noteButton = target.closest("[data-open-note]");
    if (noteButton) {
      openNote(noteButton.dataset.openNote, noteButton);
      return;
    }

    const topicButton = target.closest("[data-open-topic]");
    if (topicButton) {
      openTopic(topicButton.dataset.openTopic, topicButton);
      return;
    }

    const proposalButton = target.closest("[data-open-proposal-type]");
    if (proposalButton) {
      openProposal(
        proposalButton.dataset.openProposalType,
        proposalButton.dataset.openProposalId,
        proposalButton
      );
      return;
    }

    const likeButton = target.closest("[data-like-type]");
    if (likeButton) {
      await likeTarget(likeButton.dataset.likeType, likeButton.dataset.likeId, likeButton);
      return;
    }

    if (target.closest("[data-open-annual]")) {
      openDialog(elements.annualDialog, target.closest("[data-open-annual]"));
      return;
    }

    const closeButton = target.closest("[data-close-dialog]");
    if (closeButton) {
      closeDialog(closeButton.closest("dialog"));
      return;
    }

    const suggestion = target.closest("[data-search-suggestion]");
    if (suggestion) {
      elements.searchInput.value = suggestion.dataset.searchSuggestion;
      renderSearchResults();
      elements.searchInput.focus();
      return;
    }

    const searchResult = target.closest("[data-search-result-id]");
    if (searchResult) {
      openSearchResult(
        searchResult.dataset.searchResultType,
        searchResult.dataset.searchResultId,
        searchResult
      );
      return;
    }

    if (target.closest("#menu-trigger")) {
      toggleMobileNav();
      return;
    }

    if (target.closest("#mobile-nav a")) {
      closeMobileNav();
      return;
    }

    const editNoteButton = target.closest("[data-edit-note]");
    if (editNoteButton) {
      editNote(editNoteButton.dataset.editNote);
      return;
    }

    const editProjectButton = target.closest("[data-edit-project]");
    if (editProjectButton) {
      editProject(editProjectButton.dataset.editProject);
      return;
    }

    const tabButton = target.closest("[data-authoring-tab]");
    if (tabButton) {
      setAuthoringTab(tabButton.dataset.authoringTab);
      return;
    }

    if (target.closest("[data-new-note]")) {
      resetNoteEditor();
      return;
    }

    if (target.closest("[data-new-project]")) {
      resetProjectEditor();
      return;
    }

    if (target.closest("[data-delete-note]")) {
      await deleteCurrentNote();
      return;
    }

    if (target.closest("[data-delete-project]")) {
      await deleteCurrentProject();
      return;
    }

    const moveButton = target.closest("[data-move-project]");
    if (moveButton) {
      await moveProject(moveButton.dataset.moveProject, moveButton.dataset.direction);
      return;
    }

    const proposalStatusButton = target.closest("[data-proposal-status]");
    if (proposalStatusButton) {
      await handleProposalStatus(proposalStatusButton.dataset.proposalId, proposalStatusButton.dataset.proposalStatus);
      return;
    }

    const useProposalButton = target.closest("[data-use-proposal]");
    if (useProposalButton) {
      useProposal(useProposalButton.dataset.useProposal);
      return;
    }

    const commentStatusButton = target.closest("[data-comment-status]");
    if (commentStatusButton) {
      await handleCommentStatus(commentStatusButton.dataset.commentId, commentStatusButton.dataset.commentStatus);
      return;
    }

    if (target.closest("[data-export-content]")) {
      exportContent();
      return;
    }

    if (target.closest("[data-refresh-content]")) {
      await loadContent();
      renderAll();
      showToast("内容已从服务器重新载入。");
      return;
    }

    if (target.closest("[data-import-content]")) {
      await importContentFromTextarea();
      return;
    }

    if (target.closest("#logout-button")) {
      logoutAdmin();
    }
  }

  function handleDocumentInput(event) {
    if (event.target === elements.searchInput) {
      renderSearchResults();
    }
    if (event.target === elements.noteMarkdown) {
      elements.notePreview.innerHTML = renderMarkdown(event.target.value);
    }
  }

  function handleDocumentChange(event) {
    if (event.target === elements.noteTopicSelect) {
      populateGroupSelect(event.target.value);
    }
    if (event.target === elements.markdownUpload) {
      handleMarkdownUpload(event.target.files[0]);
    }
  }

  function handleKeydown(event) {
    const activeElement = document.activeElement;
    const isTyping = activeElement instanceof HTMLElement
      && (activeElement.matches("input, textarea, select") || activeElement.isContentEditable);

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      openSearch();
      return;
    }

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s" && elements.authoringDialog.open) {
      event.preventDefault();
      const activeForm = document.querySelector("[data-authoring-panel]:not([hidden]) form.editor-form");
      activeForm?.requestSubmit();
      return;
    }

    if (event.key === "/" && !isTyping && !document.querySelector("dialog[open]")) {
      event.preventDefault();
      openSearch();
    }
  }

  function setupDialogs() {
    document.querySelectorAll("dialog").forEach((dialog) => {
      dialog.addEventListener("click", (event) => {
        if (event.target === dialog) {
          closeDialog(dialog);
        }
      });
      dialog.addEventListener("close", () => {
        unlockPageIfNeeded();
        if (state.dialogTrigger instanceof HTMLElement && document.contains(state.dialogTrigger)) {
          state.dialogTrigger.focus({ preventScroll: true });
        }
      });
    });
  }

  function setupScrollListener() {
    window.addEventListener("scroll", () => {
      if (scrollFrame) {
        return;
      }
      scrollFrame = window.requestAnimationFrame(() => {
        updateHeaderState();
        scrollFrame = null;
      });
    }, { passive: true });
  }

  async function init() {
    setupNavigationObserver();
    setupDialogs();
    setupScrollListener();
    observeReveals();

    document.addEventListener("click", handleDocumentClick);
    document.addEventListener("submit", handleDocumentSubmit);
    document.addEventListener("input", handleDocumentInput);
    document.addEventListener("change", handleDocumentChange);
    document.addEventListener("keydown", handleKeydown);
    window.addEventListener("resize", () => {
      if (window.innerWidth > 900) {
        closeMobileNav();
      }
    });

    updateHeaderState();
    await loadContent();
    renderAll();
    renderAuthoringState();

    const studioParam = new URLSearchParams(window.location.search).get("studio");
    const viewParam = new URLSearchParams(window.location.search).get("view");
    const noteParam = new URLSearchParams(window.location.search).get("note");
    const projectParam = new URLSearchParams(window.location.search).get("project");
    const topicParam = new URLSearchParams(window.location.search).get("topic");
    if (studioParam) {
      const validTabs = ["notes", "projects", "collaboration", "data"];
      openAuthoring(validTabs.includes(studioParam) ? studioParam : "notes", elements.manageTrigger);
    } else if (["projects", "knowledge", "method", "about"].includes(viewParam)) {
      document.querySelectorAll("#main > section").forEach((section) => {
        section.hidden = section.id !== viewParam;
      });
    }
    if (noteParam && getNote(noteParam)) {
      openNote(noteParam, elements.manageTrigger);
    } else if (projectParam && getProject(projectParam)) {
      openProject(projectParam, elements.manageTrigger);
    } else if (topicParam && getTopic(topicParam)) {
      openTopic(topicParam, elements.manageTrigger);
    }

    window.setInterval(() => {
      if (!document.querySelector("dialog[open]")) {
        refreshSocial();
      }
    }, 60000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
