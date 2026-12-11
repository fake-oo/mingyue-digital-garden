(() => {
  "use strict";

  const DATA = window.READING_WORKBENCH_DATA || { books: [] };
  const VIEW_NAMES = {
    shelf: "书架",
    overview: "总览",
    chapters: "章节",
    summaries: "摘要",
    mindmap: "结构图",
    cards: "闪卡",
    chat: "陪读对话",
  };
  const STATUS_NAMES = {
    read: "已读",
    current: "当前",
    planned: "本周",
    deferred: "暂缓",
  };
  const MAP_COLORS = ["teal", "ochre", "plum", "blue"];
  const MAP_FILLS = {
    teal: "#e3efeb",
    ochre: "#f4ead9",
    plum: "#eee8f4",
    blue: "#e5eef3",
  };
  const CARD_TYPE_NAMES = {
    concept: "概念",
    framework: "框架",
    insight: "洞察",
    question: "问题",
    action: "行动",
  };
  const USER_MAP_TEMPLATE = `# 我的中心问题

这本书真正试图回答什么？

## 一、作者的主线

- 

## 二、关键论点与证据

1. 
2. 
3. 

## 三、我的补充

我把哪一点联系到了自己的经历、问题或已有知识？

## 四、我的不同意见与反例

- 

## 五、仍不清楚的问题

- 

## 六、本周可以验证的行动

- `;
  const STORAGE_KEY = "mingyue-reading-workbench-v1";
  const REVIEW_KEY = "mingyue-reading-card-review-v1";
  const USER_MAP_KEY = "mingyue-user-map-v1";

  const state = {
    bookId: localStorage.getItem(STORAGE_KEY) || DATA.books[0]?.id || "",
    view: normalizeView(location.hash.slice(1)),
    chapterFilter: "all",
    chapterQuery: "",
    selectedChapter: null,
    summaryId: null,
    mindNodeId: "root",
    mapScale: 1,
    cardScope: "book",
    cardIndex: 0,
    cardRevealed: false,
    reviewState: loadReviewState(),
    cardEditing: false,
    cardDraft: "",
    userMapBookId: "",
    userMapDirty: false,
    userMapLoading: false,
    chatBookId: "",
    chatMessages: [],
    chatCardId: "",
    chatConfigured: false,
    chatLoading: false,
    chatLoaded: false,
    chatPendingPrompt: "",
  };

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];

  function normalizeView(value) {
    return Object.prototype.hasOwnProperty.call(VIEW_NAMES, value) ? value : "overview";
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[character]));
  }

  function formatNumber(value) {
    return new Intl.NumberFormat("zh-CN").format(Number(value) || 0);
  }

  function formatDuration(seconds) {
    const minutes = Math.round((Number(seconds) || 0) / 60);
    if (!minutes) return "尚未记录";
    const hours = Math.floor(minutes / 60);
    const remain = minutes % 60;
    if (!hours) return `${remain} 分钟`;
    if (!remain) return `${hours} 小时`;
    return `${hours} 小时 ${remain} 分钟`;
  }

  function formatShortDate(value) {
    if (!value) return "时间未知";
    const date = new Date(`${value}T12:00:00`);
    if (Number.isNaN(date.getTime())) return value;
    return `${date.getMonth() + 1} 月 ${date.getDate()} 日`;
  }

  function localDateKey() {
    const now = new Date();
    return [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0"),
    ].join("-");
  }

  function activeBook() {
    return DATA.books.find((book) => book.id === state.bookId) || DATA.books[0] || null;
  }

  function loadReviewState() {
    try {
      const saved = JSON.parse(localStorage.getItem(REVIEW_KEY) || "{}");
      return saved && typeof saved === "object" ? saved : {};
    } catch {
      return {};
    }
  }

  function saveReviewState() {
    localStorage.setItem(REVIEW_KEY, JSON.stringify(state.reviewState));
  }

  function findPart(book, id) {
    return book?.parts.find((part) => part.id === id) || book?.parts[0] || null;
  }

  function currentPlanItem(book) {
    const today = localDateKey();
    const exact = book.schedule.find((item) => item.date === today);
    if (exact) return exact;
    return book.schedule.find((item) => item.date >= today) || book.schedule[book.schedule.length - 1] || null;
  }

  function renderIcons() {
    if (window.lucide?.createIcons) window.lucide.createIcons();
  }

  function showToast(message) {
    const toast = $("#toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("is-visible");
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => toast.classList.remove("is-visible"), 1800);
  }

  async function refreshProgress() {
    if (location.protocol === "file:") {
      showToast("请双击 reading-system\\启动阅读工作台.cmd，再从浏览器中点击“同步进度”。");
      return;
    }
    const button = $("#refresh-progress");
    const label = button.querySelector("span");
    const original = label.textContent;
    button.disabled = true;
    button.classList.add("is-loading");
    label.textContent = "同步中";
    try {
      const response = await fetch("/api/sync", { method: "POST" });
      const payload = await response.json();
      if (!response.ok || !payload.ok) {
        throw new Error(payload.message || "同步失败");
      }
      showToast(payload.message || "同步完成");
      setTimeout(() => location.reload(), 700);
    } catch (error) {
      showToast(`同步失败：${error.message}`);
    } finally {
      button.disabled = false;
      button.classList.remove("is-loading");
      label.textContent = original;
    }
  }

  function setUserMapStatus(text, className = "") {
    const status = $("#user-map-status");
    status.textContent = text;
    status.className = `save-state ${className}`.trim();
  }

  function localUserMaps() {
    try {
      return JSON.parse(localStorage.getItem(USER_MAP_KEY) || "{}");
    } catch {
      return {};
    }
  }

  async function loadUserMap(bookId) {
    if (!bookId || state.userMapLoading || state.userMapBookId === bookId) return;
    state.userMapLoading = true;
    setUserMapStatus("载入中");
    try {
      let content = "";
      if (location.protocol === "file:") {
        content = localUserMaps()[bookId] || "";
      } else {
        const response = await fetch(`/api/user-map?book_id=${encodeURIComponent(bookId)}`);
        const payload = await response.json();
        if (!response.ok || !payload.ok) throw new Error(payload.message || "载入失败");
        content = payload.content || "";
      }
      state.userMapBookId = bookId;
      state.userMapDirty = false;
      const editor = $("#user-map-editor");
      if (editor) editor.value = content;
      setUserMapStatus(content.trim() ? "已保存" : "尚未开始", content.trim() ? "is-saved" : "");
    } catch (error) {
      setUserMapStatus("载入失败");
      showToast(`我的结构载入失败：${error.message}`);
    } finally {
      state.userMapLoading = false;
    }
  }

  function renderUserMap(book = activeBook()) {
    if (!book) return;
    if (!state.userMapBookId && !state.userMapLoading) loadUserMap(book.id);
  }

  function insertUserMapTemplate() {
    const editor = $("#user-map-editor");
    if (editor.value.trim()) {
      showToast("已有内容。模板不会覆盖你的草稿。");
      return;
    }
    editor.value = USER_MAP_TEMPLATE;
    editor.focus();
    state.userMapDirty = true;
    setUserMapStatus("尚未保存", "is-dirty");
  }

  async function saveUserMap(showSuccess = true) {
    const book = activeBook();
    const editor = $("#user-map-editor");
    if (!book || !editor) return false;
    const content = editor.value.trimEnd();
    try {
      if (location.protocol === "file:") {
        const maps = localUserMaps();
        maps[book.id] = content;
        localStorage.setItem(USER_MAP_KEY, JSON.stringify(maps));
      } else {
        const response = await fetch("/api/user-map", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ book_id: book.id, content }),
        });
        const payload = await response.json();
        if (!response.ok || !payload.ok) throw new Error(payload.message || "保存失败");
      }
      state.userMapDirty = false;
      state.userMapBookId = book.id;
      setUserMapStatus("已保存", "is-saved");
      if (showSuccess) showToast("我的结构已保存到本地。");
      return true;
    } catch (error) {
      setUserMapStatus("保存失败", "is-dirty");
      showToast(`保存失败：${error.message}`);
      return false;
    }
  }

  function localChatMessages(bookId) {
    try {
      const chats = JSON.parse(localStorage.getItem("mingyue-reading-chat-v1") || "{}");
      return Array.isArray(chats[bookId]) ? chats[bookId] : [];
    } catch {
      return [];
    }
  }

  async function loadChat(bookId = activeBook()?.id) {
    if (!bookId) return;
    if (state.chatLoaded && state.chatBookId === bookId) {
      renderChat();
      return;
    }
    state.chatBookId = bookId;
    try {
      if (location.protocol === "file:") {
        state.chatMessages = localChatMessages(bookId);
        state.chatConfigured = false;
      } else {
        const response = await fetch(`/api/chat?book_id=${encodeURIComponent(bookId)}`);
        const payload = await response.json();
        if (!response.ok || !payload.ok) throw new Error(payload.message || "对话载入失败");
        state.chatMessages = payload.messages || [];
        state.chatConfigured = Boolean(payload.configured);
      }
      state.chatLoaded = true;
    } catch (error) {
      state.chatMessages = localChatMessages(bookId);
      state.chatConfigured = false;
      showToast(`对话载入失败：${error.message}`);
    }
    renderChat();
    if (state.chatPendingPrompt) {
      $("#chat-input").value = state.chatPendingPrompt;
      state.chatPendingPrompt = "";
      $("#chat-input").focus();
    }
  }

  function openChatWithPrompt(prompt, cardId = "") {
    state.chatCardId = cardId;
    state.chatPendingPrompt = prompt;
    state.chatLoaded = false;
    navigate("chat");
  }

  function openCardChat(card) {
    const quote = plainText(card.quote || card.title).replace(/[。！？!?]+$/, "");
    const thought = plainText(card.thought).replace(/[。！？!?]+$/, "");
    openChatWithPrompt(
      `这张闪卡说：“${quote}”。我现在的理解是：${thought}。请帮我区分作者观点和我的推断，再给我两个更深的追问和一个可能的反例。`,
      card.id
    );
  }

  function chatContextCard() {
    if (!state.chatCardId) return null;
    return (DATA.cards || []).find((card) => card.id === state.chatCardId) || null;
  }

  function chatQuickPrompts(card) {
    if (card) {
      return [
        "这张卡真正想提醒我什么？",
        "给我一个反例，挑战这张卡。",
        "结合我的理解，再追问我三个问题。",
      ];
    }
    return [
      "用一句话概括作者的核心论证。",
      "这本书最值得质疑的隐含假设是什么？",
      "对照我的结构草稿，指出三个缺口。",
      "把这一章联系到我当前最重要的问题。",
    ];
  }

  function renderChat(book = activeBook()) {
    if (!book) return;
    const card = chatContextCard();
    const configured = state.chatConfigured && location.protocol !== "file:";
    $("#chat-status-badge").textContent = configured ? "DeepSeek 可用" : "需要配置或本机服务";
    $("#chat-heading").textContent = card ? "围绕这张闪卡继续思考" : `和《${book.title}》对答`;
    $("#chat-context-chip").textContent = card
      ? `${card.title} · ${card.chapter || "章节未知"}`
      : `${book.title} · 全书上下文`;
    $("#chat-side-title").textContent = card ? card.title : book.title;
    $("#chat-context-list").innerHTML = [
      book.source_label || "目录与划线",
      `第 ${book.current_chapter_index} 章`,
      `${book.highlights.length} 条划线`,
      state.userMapBookId === book.id ? "我的结构草稿" : "结构草稿未载入",
      card ? "当前闪卡" : "全书摘要",
    ]
      .map((item) => `<span>${escapeHtml(item)}</span>`)
      .join("") +
      (card
        ? '<button type="button" class="text-button" data-clear-card>切回全书对话</button>'
        : "");
    $("#quick-prompts").innerHTML = chatQuickPrompts(card)
      .map(
        (prompt) =>
          `<button type="button" class="quick-prompt" data-prompt="${escapeHtml(prompt)}">${escapeHtml(prompt)}</button>`
      )
      .join("");

    if (!state.chatMessages.length && !state.chatLoading) {
      $("#chat-messages").innerHTML = `
        <div class="chat-empty">
          <i data-lucide="message-square-text"></i>
          <h4>从你的判断开始，而不是从标准答案开始</h4>
          <p>${configured ? "可以讨论书中观点、你的结构草稿，也可以直接追问当前闪卡。" : "请先通过“配置 DeepSeek.cmd”保存 API Key，并用“启动阅读工作台.cmd”打开本机服务。"}</p>
        </div>`;
    } else {
      $("#chat-messages").innerHTML =
        state.chatMessages
          .map(
            (message) => `
              <div class="chat-message ${escapeHtml(message.role)}">
                ${escapeHtml(message.content)}
                <span class="chat-message-meta">${
                  message.created
                    ? new Date(message.created).toLocaleString("zh-CN", {
                        month: "numeric",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })
                    : ""
                }</span>
              </div>`
          )
          .join("") +
        (state.chatLoading
          ? '<div class="chat-message assistant pending">正在阅读上下文并组织回答…</div>'
          : "");
    }
    $("#chat-send").disabled = state.chatLoading;
    renderIcons();
    requestAnimationFrame(() => {
      const messages = $("#chat-messages");
      messages.scrollTop = messages.scrollHeight;
    });
  }

  async function sendChat() {
    const book = activeBook();
    const input = $("#chat-input");
    const message = input.value.trim();
    if (!book || !message || state.chatLoading) return;
    if (location.protocol === "file:") {
      showToast("请先通过“启动阅读工作台.cmd”打开本机服务。");
      return;
    }
    if (!state.chatConfigured) {
      showToast("请先双击“配置 DeepSeek.cmd”并重启阅读工作台。");
      return;
    }
    const now = new Date().toISOString();
    const cardId = state.chatCardId;
    state.chatMessages.push({ role: "user", content: message, created: now, card_id: cardId });
    state.chatLoading = true;
    input.value = "";
    renderChat();
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          book_id: book.id,
          card_id: cardId,
          message,
        }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload.message || "模型请求失败");
      state.chatMessages.push({
        role: "assistant",
        content: payload.answer,
        created: new Date().toISOString(),
        card_id: cardId,
      });
    } catch (error) {
      state.chatMessages.pop();
      input.value = message;
      showToast(`对话失败：${error.message}`);
    } finally {
      state.chatLoading = false;
      renderChat();
    }
  }

  function init() {
    if (!DATA.books.length) {
      document.body.innerHTML = '<main style="padding:40px;font:16px sans-serif">没有可展示的阅读数据。</main>';
      return;
    }

    populateBookSelect();
    bindEvents();
    navigate(state.view, false);
    renderAll();
    if (state.view === "mindmap") loadUserMap(activeBook().id);
    if (state.view === "chat") loadChat(activeBook().id);
    renderIcons();
  }

  function populateBookSelect() {
    const select = $("#book-select");
    select.innerHTML = DATA.books
      .map(
        (book) =>
          `<option value="${escapeHtml(book.id)}">${escapeHtml(book.title)} · ${book.progress}%</option>`
      )
      .join("");
    select.value = state.bookId;
  }

  function bindEvents() {
    $("#book-select").addEventListener("change", async (event) => {
      if (state.userMapDirty) await saveUserMap(false);
      selectBook(event.target.value, state.view);
    });

    $$(".nav-item").forEach((button) => {
      button.addEventListener("click", () => navigate(button.dataset.view));
    });

    window.addEventListener("hashchange", () => {
      const view = normalizeView(location.hash.slice(1));
      if (view !== state.view) navigate(view, false);
    });

    $("#view-all-highlights").addEventListener("click", () => {
      state.chapterFilter = "highlight";
      navigate("chapters");
    });

    $("#refresh-progress").addEventListener("click", refreshProgress);

    $("#shelf-grid").addEventListener("click", async (event) => {
      const book = event.target.closest("[data-shelf-book]");
      if (!book) return;
      if (state.userMapDirty) await saveUserMap(false);
      selectBook(book.dataset.shelfBook, "overview");
    });

    $("#chapter-filters").addEventListener("click", (event) => {
      const button = event.target.closest("button[data-filter]");
      if (!button) return;
      state.chapterFilter = button.dataset.filter;
      $$("#chapter-filters button").forEach((item) => {
        item.classList.toggle("is-active", item === button);
      });
      renderChapterList();
    });

    $("#chapter-search").addEventListener("input", (event) => {
      state.chapterQuery = event.target.value.trim().toLowerCase();
      renderChapterList();
    });

    $("#chapter-list").addEventListener("click", (event) => {
      const row = event.target.closest("[data-chapter-uid]");
      if (!row) return;
      openChapter(row.dataset.chapterUid);
    });

    $("#summary-tabs").addEventListener("click", (event) => {
      const tab = event.target.closest("[data-summary-id]");
      if (!tab) return;
      state.summaryId = tab.dataset.summaryId;
      renderSummaries();
    });

    $("#card-scope").addEventListener("click", (event) => {
      const button = event.target.closest("[data-card-scope]");
      if (!button) return;
      state.cardScope = button.dataset.cardScope;
      state.cardIndex = 0;
      state.cardRevealed = false;
      $$("#card-scope button").forEach((item) => {
        item.classList.toggle("is-active", item === button);
      });
      renderCards();
    });

    $("#user-map-editor").addEventListener("input", () => {
      state.userMapDirty = true;
      setUserMapStatus("尚未保存", "is-dirty");
    });

    $(".user-map-panel").addEventListener("click", async (event) => {
      const button = event.target.closest("[data-user-map-action]");
      if (!button) return;
      const action = button.dataset.userMapAction;
      if (action === "template") {
        insertUserMapTemplate();
      } else if (action === "save") {
        await saveUserMap();
      } else if (action === "review") {
        if (await saveUserMap()) {
          openChatWithPrompt(
            "请对照我的结构草稿和参考结构，指出三个缺口、一个反例和一个值得保留的个人判断。不要直接重写我的导图。"
          );
        }
      }
    });

    $("#flashcard-stage").addEventListener("click", (event) => {
      const action = event.target.closest("[data-card-action]");
      if (!action) return;
      const command = action.dataset.cardAction;
      if (command === "reveal") {
        state.cardRevealed = true;
        renderCards();
      } else if (command === "again" || command === "known") {
        markCard(command);
      } else if (command === "next") {
        state.cardIndex += 1;
        state.cardRevealed = false;
        state.cardEditing = false;
        renderCards();
      } else if (command === "edit") {
        const card = visibleCards()[state.cardIndex];
        state.cardDraft = card?.thought || "";
        state.cardEditing = true;
        renderCards();
      } else if (command === "edit-cancel") {
        state.cardEditing = false;
        renderCards();
      } else if (command === "edit-save") {
        saveCardThought();
      } else if (command === "chat") {
        const card = visibleCards()[state.cardIndex];
        if (card) openCardChat(card);
      }
    });

    $("#flashcard-stage").addEventListener("input", (event) => {
      if (event.target.id === "card-edit-thought") {
        state.cardDraft = event.target.value;
      }
    });

    $("#card-library").addEventListener("click", (event) => {
      const item = event.target.closest("[data-card-id]");
      if (!item) return;
      const cards = visibleCards();
      const index = cards.findIndex((card) => card.id === item.dataset.cardId);
      if (index >= 0) {
        state.cardIndex = index;
        state.cardRevealed = false;
        renderCards();
      }
    });

    $("#mindmap-svg").addEventListener("click", (event) => {
      const node = event.target.closest(".map-node");
      if (!node) return;
      state.mindNodeId = node.dataset.nodeId;
      renderMindmap();
    });

    $("#chat-form").addEventListener("submit", (event) => {
      event.preventDefault();
      sendChat();
    });

    $("#chat-input").addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        sendChat();
      }
    });

    $("#quick-prompts").addEventListener("click", (event) => {
      const prompt = event.target.closest("[data-prompt]");
      if (!prompt) return;
      const input = $("#chat-input");
      input.value = prompt.dataset.prompt;
      input.focus();
    });

    $("#chat-context-list").addEventListener("click", (event) => {
      if (!event.target.closest("[data-clear-card]")) return;
      state.chatCardId = "";
      renderChat();
    });

    $("#zoom-in").addEventListener("click", () => setMapScale(state.mapScale + 0.1));
    $("#zoom-out").addEventListener("click", () => setMapScale(state.mapScale - 0.1));
    $("#zoom-reset").addEventListener("click", () => setMapScale(1));

    $("#book-cover").addEventListener("error", (event) => {
      event.target.classList.add("is-empty");
    });
  }

  function navigate(view, updateHash = true) {
    state.view = normalizeView(view);
    $$(".nav-item").forEach((item) => {
      item.classList.toggle("is-active", item.dataset.view === state.view);
    });
    $$("[data-view-panel]").forEach((panel) => {
      panel.classList.toggle("is-active", panel.dataset.viewPanel === state.view);
    });
    $("#page-title").textContent = VIEW_NAMES[state.view];
    if (updateHash) {
      try {
        history.replaceState(null, "", `#${state.view}`);
      } catch {
        location.hash = state.view;
      }
    }
    if (state.view === "mindmap") {
      requestAnimationFrame(() => {
        renderMindmap();
        loadUserMap(activeBook().id);
      });
    }
    if (state.view === "cards") requestAnimationFrame(() => renderCards());
    if (state.view === "chat") requestAnimationFrame(() => loadChat(activeBook().id));
    renderIcons();
  }

  function renderAll() {
    const book = activeBook();
    if (!book) return;
    renderSidebar(book);
    renderShelf();
    renderOverview(book);
    renderChapters(book);
    renderSummaries(book);
    renderMindmap(book);
    renderUserMap(book);
    renderCards(book);
    renderChat(book);
    renderIcons();
  }

  function selectBook(bookId, view = "overview") {
    if (!DATA.books.some((book) => book.id === bookId)) return;
    state.bookId = bookId;
    localStorage.setItem(STORAGE_KEY, bookId);
    state.selectedChapter = null;
    state.summaryId = null;
    state.mindNodeId = "root";
    state.mapScale = 1;
    state.cardIndex = 0;
    state.cardRevealed = false;
    state.cardEditing = false;
    state.userMapBookId = "";
    state.userMapDirty = false;
    state.chatBookId = "";
    state.chatMessages = [];
    state.chatCardId = "";
    state.chatLoaded = false;
    state.chatPendingPrompt = "";
    $("#book-select").value = bookId;
    navigate(view);
    renderAll();
  }

  function renderSidebar(book) {
    $("#book-title").textContent = book.title;
    $("#book-author").textContent = [book.author, book.translator ? `${book.translator} 译` : ""]
      .filter(Boolean)
      .join(" · ");
    $("#book-category").textContent = book.category || "未分类";
    $("#book-source-mode").textContent = book.source_label || (
      book.fulltext?.path ? "已接入全文" : "目录与划线"
    );
    $("#source-note").textContent = book.source_note;

    const cover = $("#book-cover");
    cover.classList.remove("is-empty");
    cover.alt = `《${book.title}》封面`;
    cover.src = book.cover || "";
    if (!book.cover) cover.classList.add("is-empty");
    $("#cover-fallback").textContent = book.title.slice(0, 1);

    $("#side-progress").textContent = `${book.progress}%`;
    $("#side-position").textContent = `第 ${book.current_chapter_index} 章 / ${book.chapters.length} 章`;
    const circumference = 2 * Math.PI * 32;
    const ring = $("#ring-value");
    ring.style.strokeDasharray = `${circumference}`;
    ring.style.strokeDashoffset = `${circumference * (1 - book.progress / 100)}`;

    const syncLabel = book.synced_at
      ? `同步于 ${new Date(book.synced_at).toLocaleString("zh-CN", {
          month: "numeric",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })}`
      : "尚未同步";
    $("#sync-note").textContent =
      location.protocol === "file:" ? `静态模式 · ${syncLabel}` : `可一键同步 · ${syncLabel}`;
    const open = $("#open-book");
    open.href = book.reader_link || "#";
    open.style.display = book.reader_link ? "" : "none";
  }

  function renderOverview(book) {
    $("#overview-heading").textContent = `《${book.title}》现在读到哪里`;
    $("#overview-confidence").textContent =
      `当前 ${book.progress}% · ${book.source_label || "目录与划线"}`;

    const words = book.chapters.reduce((sum, chapter) => sum + chapter.words, 0);
    $("#metric-strip").innerHTML = [
      {
        label: "阅读进度",
        value: `${book.progress}%`,
        note: `第 ${book.current_chapter_index} 章 / ${book.chapters.length} 章`,
      },
      {
        label: "累计阅读",
        value: formatDuration(book.reading_time_seconds),
        note: book.assessment?.importance ? `重要性 ${book.assessment.importance}/5` : "尚未评估",
      },
      {
        label: "个人划线",
        value: `${book.highlights.length} 条`,
        note: `${book.thought_count || 0} 条个人想法`,
      },
      {
        label: "内容体量",
        value: `${book.chapters.length} 章`,
        note: `${formatNumber(words)} 字`,
      },
    ]
      .map(
        (metric) => `
          <article class="metric">
            <span>${escapeHtml(metric.label)}</span>
            <strong>${escapeHtml(metric.value)}</strong>
            <small>${escapeHtml(metric.note)}</small>
          </article>`
      )
      .join("");

    const focus = findPart(book, book.focus_part_id);
    $("#focus-title").textContent = focus?.name || "本周阅读";
    $("#focus-mode").textContent = book.plan?.mode || "未定";
    $("#focus-copy").textContent = focus?.summary || book.thesis;
    $("#focus-budget").textContent = book.plan ? `${book.plan.weekly_minutes} 分钟` : "—";
    $("#focus-target").textContent = book.plan ? `约 ${book.plan.expected_book_progress}%` : "—";
    $("#focus-speed").textContent = book.plan ? `${book.plan.chars_per_minute} 字/分` : "—";

    const today = currentPlanItem(book);
    $("#today-title").textContent = today?.date === localDateKey() ? "今天的任务" : "下一项任务";
    $("#today-minutes").textContent = today ? `${today.minutes} 分钟` : "—";
    const copy = {
      preview: "先看剩余目录与本周问题，修正章节优先级。",
      reading: "只读指定章节。时间到就停，保留至少一条自己的判断。",
      buffer: "补读、合并重复观点，并把作者主张和自己的解释分开。",
      review: "先凭记忆复述，再看笔记。最后画自己的导图。",
    };
    $("#today-copy").textContent = today?.date
      ? `${formatShortDate(today.date)} · ${copy[today.kind] || today.title}`
      : "当前计划尚未生成。";
    $("#today-chapters").innerHTML = (today?.chapters || [])
      .map((chapter) => `<span>${escapeHtml(chapter)}</span>`)
      .join("");

    const currentChapter = book.chapters.find(
      (chapter) => chapter.uid === String(book.current_chapter_index) ||
        chapter.index === book.current_chapter_index
    ) || book.chapters.find((chapter) => chapter.index === book.current_chapter_index);
    $("#today-question").textContent =
      currentChapter?.question || focus?.question || "今天读到的内容，改变了我的哪个判断？";

    renderChapterStrip(book);

    $("#recent-highlights").innerHTML = [...book.highlights]
      .reverse()
      .slice(0, 5)
      .map(
        (item) => `
          <article class="highlight-item">
            <i class="highlight-mark"></i>
            <blockquote>${escapeHtml(item.text)}</blockquote>
            <small>${escapeHtml(item.chapter_title)}</small>
          </article>`
      )
      .join("") || '<p class="empty-copy">尚无个人划线。</p>';

    $("#book-thesis").textContent = book.thesis;
    $("#theme-bars").innerHTML = renderThemeRows(book.theme_clusters);
  }

  function renderChapterStrip(book) {
    const strip = $("#chapter-strip");
    strip.innerHTML = book.chapters
      .map(
        (chapter) => `
          <button
            type="button"
            class="chapter-segment ${chapter.status}"
            data-strip-chapter="${escapeHtml(chapter.uid)}"
            title="第 ${chapter.index} 章：${escapeHtml(chapter.title)} · ${STATUS_NAMES[chapter.status]}"
            aria-label="第 ${chapter.index} 章 ${escapeHtml(chapter.title)}"></button>`
      )
      .join("");
    strip.querySelectorAll("[data-strip-chapter]").forEach((button) => {
      button.addEventListener("click", () => {
        navigate("chapters");
        openChapter(button.dataset.stripChapter);
      });
    });
    $("#current-chapter-label").textContent = `第 ${book.current_chapter_index} 章 · ${book.current_chapter_title}`;
    $("#current-excerpt").textContent = book.current_excerpt
      ? `当前位置摘录：${book.current_excerpt}`
      : "当前章节摘录尚未同步。";
  }

  function renderThemeRows(clusters) {
    return clusters
      .map(
        (cluster) => `
          <div class="theme-row">
            <span>${escapeHtml(cluster.name)}</span>
            <div class="bar-track"><div class="bar-value ${escapeHtml(cluster.color)}" style="width:${cluster.percent}%"></div></div>
            <strong>${cluster.count}</strong>
          </div>`
      )
      .join("");
  }

  function renderShelf() {
    const books = [...DATA.books].sort((left, right) => {
      const rank = (book) => {
        if (book.progress >= 100) return 2;
        if (book.progress > 0) return 0;
        return 1;
      };
      return rank(left) - rank(right) || right.progress - left.progress;
    });
    const reading = books.filter((book) => book.progress > 0 && book.progress < 100).length;
    const finished = books.filter((book) => book.progress >= 100).length;
    const cards = books.reduce((sum, book) => sum + (book.card_count || 0), 0);
    $("#shelf-count").textContent = `${books.length} 本`;
    $("#shelf-stats").innerHTML = [
      ["书架藏书", `${books.length} 本`, "已同步到本地"],
      ["正在阅读", `${reading} 本`, "进度 1%-99%"],
      ["已经读完", `${finished} 本`, "微信读书进度 100%"],
      ["知识闪卡", `${cards} 张`, "可跨书进入复盘"],
    ]
      .map(
        ([label, value, note]) => `
          <article class="metric">
            <span>${escapeHtml(label)}</span>
            <strong>${escapeHtml(value)}</strong>
            <small>${escapeHtml(note)}</small>
          </article>`
      )
      .join("");
    $("#shelf-grid").innerHTML = books
      .map((book) => {
        const status =
          book.progress >= 100 ? "已读完" : book.progress > 0 ? "在读" : "未开始";
        return `
          <button
            type="button"
            class="shelf-book ${book.id === state.bookId ? "is-current" : ""}"
            data-shelf-book="${escapeHtml(book.id)}">
            <span class="shelf-cover">
              <img src="${escapeHtml(book.cover)}" alt="" class="${book.cover ? "" : "is-empty"}">
              <span>${escapeHtml(book.title.slice(0, 1))}</span>
            </span>
            <span class="shelf-copy">
              <h4>${escapeHtml(book.title)}</h4>
              <p>${escapeHtml(book.author || "作者未知")}</p>
              <span class="shelf-progress">
                <span class="bar-track"><span class="bar-value" style="display:block;width:${book.progress}%"></span></span>
                <strong>${book.progress}%</strong>
              </span>
              <span class="shelf-meta">
                <span>${escapeHtml(status)}</span>
                <span>${book.chapters.length} 章</span>
                <span>${book.card_count || 0} 张卡</span>
                <span>${escapeHtml(book.source_label || "目录与划线")}</span>
              </span>
            </span>
          </button>`;
      })
      .join("");
    $$("#shelf-grid img").forEach((image) => {
      image.addEventListener("error", () => image.classList.add("is-empty"));
    });
  }

  function visibleCards() {
    const source =
      state.cardScope === "all"
        ? DATA.cards || []
        : (activeBook()?.cards || []);
    return [...source].sort((left, right) => {
      const leftState = state.reviewState[left.id];
      const rightState = state.reviewState[right.id];
      const leftTime = leftState?.reviewedAt || "";
      const rightTime = rightState?.reviewedAt || "";
      return leftTime.localeCompare(rightTime);
    });
  }

  function plainText(value) {
    return String(value || "")
      .replace(/^>\s?/gm, "")
      .replace(/\*\*(.*?)\*\*/g, "$1")
      .replace(/`(.*?)`/g, "$1")
      .trim();
  }

  function markCard(command) {
    const cards = visibleCards();
    if (!cards.length) return;
    const card = cards[state.cardIndex % cards.length];
    const previous = state.reviewState[card.id] || {};
    state.reviewState[card.id] = {
      result: command,
      reviewedAt: new Date().toISOString(),
      reviews: (Number(previous.reviews) || 0) + 1,
    };
    saveReviewState();
    state.cardIndex = (state.cardIndex + 1) % cards.length;
    state.cardRevealed = false;
    renderCards();
    showToast(command === "known" ? "已标记：记住了" : "已加入下一次重点复盘");
  }

  async function saveCardThought() {
    const card = visibleCards()[state.cardIndex];
    if (!card) return;
    if (location.protocol === "file:") {
      showToast("编辑我的理解需要通过“启动阅读工作台.cmd”打开本机服务。");
      return;
    }
    try {
      const response = await fetch("/api/card-thought", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          card_id: card.id,
          thought: state.cardDraft,
        }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload.message || "保存失败");
      card.thought = state.cardDraft;
      state.cardEditing = false;
      renderCards();
      showToast("我的理解已写入本地卡片。");
    } catch (error) {
      showToast(`卡片保存失败：${error.message}`);
    }
  }

  function renderCards(book = activeBook()) {
    if (!book) return;
    const cards = visibleCards();
    const reviewed = cards.filter((card) => state.reviewState[card.id]?.result === "known").length;
    const needsReview = cards.filter(
      (card) => !state.reviewState[card.id] || state.reviewState[card.id]?.result === "again"
    ).length;
    $("#card-count-badge").textContent = `${cards.length} 张`;
    $("#card-library-count").textContent = `${cards.length} 张`;
    $$("#card-scope button").forEach((button) => {
      button.classList.toggle("is-active", button.dataset.cardScope === state.cardScope);
    });

    if (!cards.length) {
      $("#flashcard-stage").innerHTML = `
        <div class="empty-state">
          <i data-lucide="gallery-vertical-end"></i>
          <h3>还没有闪卡</h3>
          <p>先选中一条划线，在对话里说“把这条划线做成闪卡”。卡片会写入本地 Markdown，并自动出现在这里。</p>
        </div>`;
      $("#flashcard-side").innerHTML = `
        <p class="section-label">复盘规则</p>
        <h3>不是背金句</h3>
        <p class="empty-copy">闪卡应同时包含：可核验原文、你自己的理解、使用场景和一个追问。</p>`;
      $("#card-library").innerHTML = "";
      renderIcons();
      return;
    }

    if (state.cardIndex >= cards.length) state.cardIndex = 0;
    const card = cards[state.cardIndex];
    const review = state.reviewState[card.id] || {};
    const typeName = CARD_TYPE_NAMES[card.type] || card.type;
    const source = [card.book_title, card.chapter].filter(Boolean).join(" · ");
    const editArea = state.cardEditing
      ? `<div class="card-edit-area">
          <label for="card-edit-thought">补充我的理解</label>
          <textarea id="card-edit-thought" rows="5">${escapeHtml(state.cardDraft)}</textarea>
          <div class="user-map-actions">
            <button class="primary-button" type="button" data-card-action="edit-save">
              <i data-lucide="save"></i><span>保存理解</span>
            </button>
            <button class="secondary-button" type="button" data-card-action="edit-cancel">
              <i data-lucide="x"></i><span>取消</span>
            </button>
          </div>
        </div>`
      : "";
    const answer = state.cardRevealed
      ? `<div class="flashcard-answer">
          ${
            card.quote
              ? `<div class="answer-block quote"><span>原文锚点</span><p>${escapeHtml(plainText(card.quote))}</p></div>`
              : ""
          }
          <div class="answer-block"><span>我的理解</span><p>${escapeHtml(
            plainText(card.thought) || "待补充：用自己的话重写这个观点。"
          )}</p></div>
          ${
            card.use_case
              ? `<div class="answer-block"><span>何时使用</span><p>${escapeHtml(plainText(card.use_case))}</p></div>`
              : ""
          }
          <div class="answer-block"><span>继续追问</span><p>${escapeHtml(
            plainText(card.question) || "这个观点在什么情况下会失效？"
          )}</p></div>
          ${editArea}
        </div>
        <div class="flashcard-controls">
          <button class="review-button again" type="button" data-card-action="again">
            <i data-lucide="rotate-ccw"></i><span>再想一次</span>
          </button>
          <button class="review-button known" type="button" data-card-action="known">
            <i data-lucide="check"></i><span>记住了</span>
          </button>
          <button class="secondary-button" type="button" data-card-action="next">
            <i data-lucide="arrow-right"></i><span>下一张</span>
          </button>
          <button class="secondary-button" type="button" data-card-action="edit">
            <i data-lucide="pencil-line"></i><span>编辑我的理解</span>
          </button>
          <button class="secondary-button" type="button" data-card-action="chat">
            <i data-lucide="message-square-text"></i><span>围绕这张卡对话</span>
          </button>
        </div>`
      : `<p class="flashcard-prompt">${escapeHtml(plainText(card.review_prompt || card.title))}</p>
        <div class="flashcard-controls">
          <button class="primary-button" type="button" data-card-action="reveal">
            <i data-lucide="eye"></i><span>翻面查看</span>
          </button>
        </div>`;
    $("#flashcard-stage").innerHTML = `
      <div class="flashcard-face">
        <span class="card-type">${escapeHtml(typeName)}</span>
        <h3>${escapeHtml(card.title)}</h3>
        <span class="flashcard-source">${escapeHtml(source || "来源待补充")}</span>
        ${answer}
      </div>`;

    $("#flashcard-side").innerHTML = `
      <p class="section-label">本次复盘</p>
      <h3>${state.cardScope === "all" ? "全部书" : book.title}</h3>
      <div class="review-stat"><span>卡片总数</span><strong>${cards.length}</strong></div>
      <div class="review-stat"><span>已记住</span><strong>${reviewed}</strong></div>
      <div class="review-stat"><span>需要再看</span><strong>${needsReview}</strong></div>
      <div class="review-stat"><span>当前卡片复习</span><strong>${review.reviews || 0} 次</strong></div>
      <div class="review-progress">
        <div class="bar-track"><div class="bar-value" style="width:${cards.length ? Math.round(reviewed / cards.length * 100) : 0}%"></div></div>
      </div>
      <div class="shelf-meta">
        ${String(card.tags || "")
          .split(",")
          .filter(Boolean)
          .map((tag) => `<span>${escapeHtml(tag.trim())}</span>`)
          .join("")}
      </div>`;

    $("#card-library").innerHTML = cards
      .map(
        (item, index) => `
          <button type="button" class="library-card" data-card-id="${escapeHtml(item.id)}">
            <span class="card-type">${escapeHtml(CARD_TYPE_NAMES[item.type] || item.type)}</span>
            <h4>${escapeHtml(item.title)}</h4>
            <p>${escapeHtml(plainText(item.quote || item.thought) || "待补充卡片内容")}</p>
            <small>${escapeHtml(item.book_title)} · ${escapeHtml(item.chapter || "章节未知")} · ${index + 1}</small>
          </button>`
      )
      .join("");
    renderIcons();
  }

  function chapterMatches(chapter, query, filter) {
    if (filter === "read" && !["read", "current"].includes(chapter.status)) return false;
    if (filter === "planned" && chapter.status !== "planned") return false;
    if (filter === "highlight" && !chapter.highlights.length && !chapter.popular.length) return false;
    if (!query) return true;
    const haystack = [
      chapter.title,
      chapter.summary,
      chapter.question,
      ...chapter.highlights.map((item) => item.text),
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(query);
  }

  function renderChapters(book) {
    if (!state.selectedChapter) {
      const current = book.chapters.find((chapter) => chapter.index === book.current_chapter_index);
      state.selectedChapter = current?.uid || book.chapters[0]?.uid || null;
    }
    renderChapterList(book);
    renderChapterDetail(book);
  }

  function renderChapterList(book = activeBook()) {
    if (!book) return;
    const chapters = book.chapters.filter((chapter) =>
      chapterMatches(chapter, state.chapterQuery, state.chapterFilter)
    );
    $("#chapter-count").textContent = `${chapters.length} 章`;
    $("#chapter-list").innerHTML =
      chapters
        .map(
          (chapter) => `
            <button
              type="button"
              class="chapter-row ${chapter.uid === state.selectedChapter ? "is-selected" : ""}"
              data-chapter-uid="${escapeHtml(chapter.uid)}">
              <span class="chapter-title-cell">
                <strong>${chapter.index}. ${escapeHtml(chapter.title)}</strong>
                <small>${chapter.summary ? "有章节线索" : "仅有目录信息"}${chapter.highlights.length ? ` · ${chapter.highlights.length} 条划线` : ""}</small>
              </span>
              <span class="chapter-words">${formatNumber(chapter.words)}</span>
              <span class="chapter-state ${chapter.status}">${STATUS_NAMES[chapter.status]}</span>
            </button>`
        )
        .join("") || '<p class="empty-copy" style="padding:18px">没有符合条件的章节。</p>';
  }

  function openChapter(uid) {
    state.selectedChapter = uid;
    const book = activeBook();
    renderChapterList(book);
    renderChapterDetail(book);
    const panel = $(".chapter-detail");
    if (panel) panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function renderChapterDetail(book = activeBook()) {
    const chapter = book.chapters.find((item) => item.uid === state.selectedChapter);
    const panel = $("#chapter-detail");
    if (!chapter) {
      panel.innerHTML = '<p class="empty-copy">选择一章查看阅读线索。</p>';
      return;
    }
    const part = book.parts.find(
      (item) => item.chapter_min <= chapter.index && chapter.index <= item.chapter_max
    );
    const highlightHtml = chapter.highlights.length
      ? chapter.highlights
          .map(
            (item) => `
              <blockquote class="detail-highlight">
                ${escapeHtml(item.text)}
                ${item.created ? `<small> · ${escapeHtml(item.created)}</small>` : ""}
              </blockquote>`
          )
          .join("")
      : '<p class="empty-copy">这一章还没有个人划线。</p>';
    const popularHtml = chapter.popular.length
      ? chapter.popular
          .slice(0, 5)
          .map(
            (item) => `
              <div class="detail-popular">
                <span>${escapeHtml(item.text)}</span>
                <strong>${item.count} 人</strong>
              </div>`
          )
          .join("")
      : '<p class="empty-copy">没有社区热门划线。</p>';

    panel.innerHTML = `
      <p class="detail-kicker">第 ${chapter.index} 章 · ${escapeHtml(part?.name || "全书")}</p>
      <h3>${escapeHtml(chapter.title)}</h3>
      <div class="detail-meta">
        <span>${formatNumber(chapter.words)} 字</span>
        <span class="chapter-state ${chapter.status}">${STATUS_NAMES[chapter.status]}</span>
        <span>${chapter.highlights.length} 条个人划线</span>
      </div>
      <section class="detail-section">
        <h4>章节线索</h4>
        <p>${escapeHtml(
          chapter.summary ||
            "尚未配置基于正文的章节摘要。当前只能根据标题、阅读位置和划线观察这一章。"
        )}</p>
      </section>
      ${
        chapter.question
          ? `<section class="detail-section"><h4>阅读问题</h4><p>${escapeHtml(chapter.question)}</p></section>`
          : ""
      }
      <section class="detail-section">
        <h4>我的划线</h4>
        ${highlightHtml}
      </section>
      <section class="detail-section">
        <h4>社区热门划线</h4>
        ${popularHtml}
      </section>`;
  }

  function renderSummaries(book = activeBook()) {
    if (!book) return;
    if (!state.summaryId || !book.parts.some((part) => part.id === state.summaryId)) {
      state.summaryId = book.focus_part_id || book.parts[0]?.id;
    }
    $("#summary-tabs").innerHTML = book.parts
      .map(
        (part) => `
          <button
            type="button"
            class="summary-tab ${part.id === state.summaryId ? "is-active" : ""}"
            data-summary-id="${escapeHtml(part.id)}">
            <span>${escapeHtml(part.range)}</span>
            <strong>${escapeHtml(part.name)} · ${part.progress}%</strong>
          </button>`
      )
      .join("");

    const part = findPart(book, state.summaryId);
    $("#summary-main").innerHTML = `
      <p class="section-label">${escapeHtml(part.range)}</p>
      <h3>${escapeHtml(part.name)}</h3>
      <span class="summary-range">已读 ${part.read_count} / ${part.chapter_count} 章 · ${part.highlights.length} 条划线可关联</span>
      <div class="summary-progress">
        <div class="bar-track"><div class="bar-value" style="width:${part.progress}%"></div></div>
        <strong>${part.progress}%</strong>
      </div>
      <p class="summary-lead">${escapeHtml(part.summary)}</p>
      <ol class="claim-list">
        ${part.claims.map((claim) => `<li>${escapeHtml(claim)}</li>`).join("")}
      </ol>
      ${
        part.caveat
          ? `<div class="summary-caveat"><span>需要保留的疑问</span><p>${escapeHtml(part.caveat)}</p></div>`
          : ""
      }`;

    $("#summary-side").innerHTML = `
      <p class="section-label">这一部分要回答</p>
      <h3>带着问题读，摘要才有用</h3>
      <div class="side-question">
        <span>阅读问题</span>
        <p>${escapeHtml(part.question || "这一部分的核心问题是什么？")}</p>
      </div>
      <div class="side-highlights">
        ${
          part.highlights.length
            ? part.highlights
                .slice(0, 4)
                .map((item) => `<blockquote>${escapeHtml(item.text)}</blockquote>`)
                .join("")
            : '<p class="empty-copy">这一部分还没有个人划线。</p>'
        }
      </div>`;
    $("#theme-detail-bars").innerHTML = renderThemeRows(book.theme_clusters);
  }

  function flattenMap(root) {
    const result = [];
    function visit(node, parent = null, depth = 0, branch = null) {
      const currentBranch = depth === 1 ? node.id : branch;
      result.push({ ...node, parent, depth, branch: currentBranch });
      (node.children || []).forEach((child) => visit(child, node.id, depth + 1, currentBranch));
    }
    visit(root);
    return result;
  }

  function wrapLabel(label, limit = 8) {
    if (!label) return [""];
    if (label.length <= limit) return [label];
    const lines = [];
    for (let index = 0; index < label.length; index += limit) {
      lines.push(label.slice(index, index + limit));
    }
    return lines.slice(0, 2);
  }

  function svgText(x, y, lines, className = "") {
    const lineHeight = 15;
    const start = y - ((lines.length - 1) * lineHeight) / 2;
    return `<text class="${className}" x="${x}" y="${start}" text-anchor="middle" dominant-baseline="middle">${lines
      .map((line, index) => `<tspan x="${x}" dy="${index === 0 ? 0 : lineHeight}">${escapeHtml(line)}</tspan>`)
      .join("")}</text>`;
  }

  function renderMindmap(book = activeBook()) {
    if (!book?.mindmap?.root) return;
    const nodes = flattenMap(book.mindmap.root);
    const nodeMap = new Map(nodes.map((node) => [node.id, node]));
    if (!nodeMap.has(state.mindNodeId)) state.mindNodeId = book.mindmap.root.id;

    const root = nodes[0];
    const branches = nodes.filter((node) => node.depth === 1);
    const leavesByBranch = new Map(
      branches.map((branch) => [branch.id, nodes.filter((node) => node.parent === branch.id)])
    );
    const positions = new Map();
    const leafSpacing = 38;
    const top = 44;
    let leafIndex = 0;

    branches.forEach((branch) => {
      const leaves = leavesByBranch.get(branch.id) || [];
      const leafYs = [];
      leaves.forEach((leaf) => {
        const y = top + leafIndex * leafSpacing;
        positions.set(leaf.id, { x: 620, y, width: 160, height: 40 });
        leafYs.push(y);
        leafIndex += 1;
      });
      const branchY = leafYs.length
        ? leafYs.reduce((sum, value) => sum + value, 0) / leafYs.length
        : top;
      positions.set(branch.id, { x: 350, y: branchY, width: 160, height: 46 });
    });

    const branchYs = branches.map((branch) => positions.get(branch.id).y);
    const rootY = branchYs.length
      ? branchYs.reduce((sum, value) => sum + value, 0) / branchYs.length
      : 320;
    positions.set(root.id, { x: 110, y: rootY, width: 170, height: 58 });

    const edges = [];
    nodes.forEach((node) => {
      if (!node.parent) return;
      const parent = positions.get(node.parent);
      const child = positions.get(node.id);
      if (!parent || !child) return;
      const x1 = parent.x + parent.width;
      const y1 = parent.y;
      const x2 = child.x;
      const y2 = child.y;
      const control = (x1 + x2) / 2;
      edges.push(
        `<path class="map-edge" d="M ${x1} ${y1} C ${control} ${y1}, ${control} ${y2}, ${x2} ${y2}"></path>`
      );
    });

    const nodeMarkup = nodes
      .map((node) => {
        const position = positions.get(node.id);
        if (!position) return "";
        const branchIndex = Math.max(0, branches.findIndex((branch) => branch.id === node.branch));
        const color = MAP_COLORS[branchIndex % MAP_COLORS.length];
        const fill =
          node.depth === 0
            ? "#1b6255"
            : node.depth === 1
              ? MAP_FILLS[color]
              : "#fffdf8";
        const lines = wrapLabel(node.label, node.depth === 0 ? 8 : 9);
        return `
          <g
            class="map-node ${node.depth === 0 ? "root" : node.depth === 1 ? "branch" : "leaf"} ${node.id === state.mindNodeId ? "is-selected" : ""}"
            data-node-id="${escapeHtml(node.id)}"
            data-color="${color}"
            transform="translate(${position.x} ${position.y})">
            <rect
              x="${-position.width / 2}"
              y="${-position.height / 2}"
              width="${position.width}"
              height="${position.height}"
              rx="6"
              fill="${fill}"></rect>
            ${svgText(0, 0, lines)}
          </g>`;
      })
      .join("");

    $("#mindmap-svg").innerHTML = `
      <g>${edges.join("")}</g>
      <g>${nodeMarkup}</g>`;
    $("#mindmap-svg").style.transform = `scale(${state.mapScale})`;
    $("#mindmap-confidence").textContent = `结构图置信度 · ${book.mindmap.root.confidence || "中"}`;
    renderMindInspector(book, nodeMap);
    renderIcons();
  }

  function renderMindInspector(book, nodeMap) {
    const node = nodeMap.get(state.mindNodeId) || book.mindmap.root;
    const parent = node.parent ? nodeMap.get(node.parent) : null;
    $("#mindmap-inspector").innerHTML = `
      <p class="section-label">${node.depth === 0 ? "全书根节点" : parent ? parent.label : "分支"}</p>
      <h3>${escapeHtml(node.label)}</h3>
      <p>${escapeHtml(node.note)}</p>
      <div class="confidence-line">
        <span>AI 综合</span>
        <strong>${escapeHtml(node.confidence || "中")}置信度</strong>
      </div>`;
  }

  function setMapScale(value) {
    state.mapScale = Math.min(1.5, Math.max(0.65, Math.round(value * 10) / 10));
    const svg = $("#mindmap-svg");
    if (svg) svg.style.transform = `scale(${state.mapScale})`;
    showToast(`结构图缩放 ${Math.round(state.mapScale * 100)}%`);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
