// 화면 전환 애니메이션은 JavaScript가 정상 연결되었을 때만 활성화합니다.
const rootElement = document.documentElement;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

rootElement.classList.add("motion-enabled");

// 카페 정보는 이 배열에서 한 번에 관리합니다.
// 현재 혼잡도와 확인 시각은 실제 조사 결과가 아닌 화면 확인용 데모 데이터입니다.
const cafes = [
  {
    name: "할리스 성균관대점",
    description: "캠퍼스 주변에서 가볍게 머물 곳을 찾을 때 확인해 보세요.",
    status: "여유",
    checkedAt: "12분 전",
  },
  {
    name: "킹스커피",
    description: "성균관대 주변의 카페 선택지를 비교할 수 있도록 소개합니다.",
    status: "보통",
    checkedAt: "18분 전",
  },
  {
    name: "스타벅스 성대입구점",
    description: "방문 전 최근 혼잡 상태를 빠르게 살펴볼 수 있습니다.",
    status: "혼잡",
    checkedAt: "7분 전",
  },
  {
    name: "이디야커피 성균관대점",
    description: "최근 확인 정보가 들어오면 혼잡 상태를 안내합니다.",
    status: "확인 필요",
    checkedAt: "아직 확인되지 않음",
  },
];

// 층 구성은 사용자가 확인한 정보이며, 각 층의 혼잡도만 UI 확인용 데모입니다.
const demoFloorData = [
  [
    { name: "1층", status: "여유" },
    { name: "2층", status: "보통" },
    { name: "3층", status: "여유" },
    { name: "4층", status: "확인 필요" },
  ],
  [
    { name: "2층", status: "보통" },
  ],
  [
    { name: "1층", note: "픽업 전용 · 좌석 없음" },
    { name: "2층", status: "혼잡" },
  ],
  [
    { name: "1층", status: "확인 필요" },
  ],
];

const cafeGrid = document.querySelector("#cafe-grid");
const filterButtons = document.querySelectorAll(".filter-button");
const resultCount = document.querySelector("#result-count");

const introScreen = document.querySelector("#intro-screen");
const cafesScreen = document.querySelector("#cafes-screen");
const enterCafesButton = document.querySelector("#enter-cafes-button");
const backToIntroButton = document.querySelector("#back-to-intro-button");
const introTitle = document.querySelector("#intro-title");
const cafesTitle = document.querySelector("#cafes-title");

const detailLayer = document.querySelector("#detail-layer");
const detailPanel = document.querySelector("#detail-panel");
const detailCloseButton = document.querySelector("#dialog-close-button");
const sheetDragZone = document.querySelector("#sheet-drag-zone");
const detailTitle = document.querySelector("#detail-title");
const detailStatus = document.querySelector("#detail-status");
const detailCheckedTime = document.querySelector("#detail-checked-time");
const detailDescription = document.querySelector("#detail-description");
const detailCafeNumber = document.querySelector("#detail-cafe-number");
const detailTags = document.querySelector("#detail-tags");
const detailFloorList = document.querySelector("#detail-floor-list");
const toast = document.querySelector("#toast");

let cardObserver = null;
let cardSafetyTimer = null;
let filterTimer = null;
let filterRequestId = 0;
let activeFilter = "전체";
let pressedCard = null;

let isDialogOpen = false;
let lastDialogTrigger = null;
let lockedScrollY = 0;
let dialogCloseTimer = null;

let isDraggingSheet = false;
let dragPointerId = null;
let dragStartY = 0;
let dragDistance = 0;
let toastTimer = null;

let currentView = window.location.hash === "#cafes" ? "cafes" : "intro";
let pendingView = null;
let isViewTransitioning = false;
let viewTransitionTimer = null;
let introReadyTimer = null;

// 혼잡도에 맞는 CSS 배지 이름을 돌려줍니다.
function getStatusClass(status) {
  const statusClasses = {
    여유: "badge-available",
    보통: "badge-normal",
    혼잡: "badge-crowded",
    "확인 필요": "badge-unconfirmed",
  };

  return statusClasses[status] || "badge-unconfirmed";
}

function revealCardsImmediately(cards) {
  cards.forEach((card) => {
    card.style.setProperty("--card-delay", "0ms");
    card.classList.add("is-visible");
  });
}

// 화면에 들어오는 카드를 하나씩 보여 주는 관찰 기능을 준비합니다.
function observeCards(cards, { initial = false } = {}) {
  if (cardObserver) {
    cardObserver.disconnect();
    cardObserver = null;
  }

  if (cardSafetyTimer) {
    window.clearTimeout(cardSafetyTimer);
  }

  if (reduceMotion || !("IntersectionObserver" in window)) {
    revealCardsImmediately(cards);
    return;
  }

  cards.forEach((card, index) => {
    const delay = initial ? 620 + Math.min(index, 1) * 90 : Math.min(index * 65, 195);
    card.style.setProperty("--card-delay", `${delay}ms`);
  });

  try {
    cardObserver = new IntersectionObserver(
      (entries, observer) => {
        const visibleEntries = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);

        visibleEntries.forEach((entry, visibleIndex) => {
          // 첫 화면 등장 이후 스크롤된 카드는 짧은 stagger만 사용합니다.
          if (!initial || performance.now() > 1100) {
            entry.target.style.setProperty("--card-delay", `${visibleIndex * 70}ms`);
          }

          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        });
      },
      {
        threshold: 0.12,
        rootMargin: "0px 0px -28px 0px",
      },
    );

    const currentObserver = cardObserver;
    let observationStarted = false;
    const startObserving = () => {
      if (observationStarted || cardObserver !== currentObserver) return;
      observationStarted = true;
      cards.forEach((card) => {
        if (card.isConnected) currentObserver.observe(card);
      });
    };

    window.requestAnimationFrame(startObserving);
    window.setTimeout(startObserving, 60);

    // 현재 화면 안의 카드는 관찰 콜백이 지연되어도 즉시 등장 절차를 시작합니다.
    const revealCardsInViewport = () => {
      cards.forEach((card) => {
        if (!card.isConnected || card.classList.contains("is-visible")) return;
        const rect = card.getBoundingClientRect();
        if (rect.bottom > 0 && rect.top < window.innerHeight) {
          card.classList.add("is-visible");
          currentObserver.unobserve(card);
        }
      });
    };

    window.requestAnimationFrame(revealCardsInViewport);
    window.setTimeout(revealCardsInViewport, 80);
  } catch (error) {
    // 관찰 기능 생성에 실패해도 카드 자체는 항상 볼 수 있어야 합니다.
    revealCardsImmediately(cards);
    return;
  }

  // 드물게 관찰 콜백이 지연되면 현재 화면 근처의 카드만 안전하게 표시합니다.
  cardSafetyTimer = window.setTimeout(() => {
    cards.forEach((card) => {
      const cardTop = card.getBoundingClientRect().top;
      if (!card.classList.contains("is-visible") && cardTop < window.innerHeight + 80) {
        card.style.setProperty("--card-delay", "0ms");
        card.classList.add("is-visible");
        cardObserver?.unobserve(card);
      }
    });
  }, 1500);

  // 첫 화면에 없던 카드는 나중에 스크롤될 때 긴 시작 지연 없이 나타납니다.
  if (initial) {
    window.setTimeout(() => {
      cards.forEach((card, index) => {
        if (!card.classList.contains("is-visible")) {
          card.style.setProperty("--card-delay", `${(index % 2) * 70}ms`);
        }
      });
    }, 1050);
  }
}

// 전달받은 카페 목록을 카드 HTML로 만들어 화면에 보여줍니다.
function renderCafes(cafeList, options = {}) {
  cafeGrid.innerHTML = cafeList
    .map((cafe) => {
      const cafeIndex = cafes.indexOf(cafe);
      const cafeNumber = cafeIndex + 1;

      return `
        <article
          class="cafe-card cafe-card--${cafeNumber} is-animatable"
          data-cafe-index="${cafeIndex}"
          role="button"
          tabindex="0"
          aria-label="${cafe.name} 상세 정보 열기"
        >
          <div class="card-visual" aria-hidden="true">
            <span class="visual-number">CAFE ${String(cafeNumber).padStart(2, "0")}</span>
            <span class="visual-line"></span>
          </div>

          <div class="card-body">
            <div class="card-topline">
              <h3 class="cafe-name">${cafe.name}</h3>
              <span class="demo-chip">데모 데이터</span>
            </div>

            <p class="cafe-description">${cafe.description}</p>

            <div class="card-meta">
              <span class="status-badge ${getStatusClass(cafe.status)}">${cafe.status}</span>
              <p class="checked-time">마지막 확인 · ${cafe.checkedAt}</p>
            </div>

            <div class="card-footer">
              <span class="card-footer-label">KINGO CURATION</span>
              <button class="detail-button" type="button" aria-label="${cafe.name} 상세 정보 열기">
                상세보기
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join("");

  resultCount.textContent = `${cafeList.length}곳 표시 중`;
  observeCards([...cafeGrid.querySelectorAll(".cafe-card")], options);
}

// 마지막으로 누른 필터만 반영해 빠른 연속 입력에서도 목록이 꼬이지 않게 합니다.
function applyFilter(selectedFilter) {
  activeFilter = selectedFilter;
  filterRequestId += 1;
  const currentRequestId = filterRequestId;

  if (filterTimer) {
    window.clearTimeout(filterTimer);
    filterTimer = null;
  }

  const filteredCafes =
    selectedFilter === "전체"
      ? cafes
      : cafes.filter((cafe) => cafe.status === selectedFilter);

  const commitFilter = () => {
    if (currentRequestId !== filterRequestId) return;

    renderCafes(filteredCafes);

    const finishGridTransition = () => {
      if (currentRequestId === filterRequestId) {
        cafeGrid.classList.remove("is-filtering");
      }
    };

    window.requestAnimationFrame(finishGridTransition);
    window.setTimeout(finishGridTransition, 60);
  };

  if (reduceMotion) {
    commitFilter();
    return;
  }

  cafeGrid.classList.add("is-filtering");
  filterTimer = window.setTimeout(commitFilter, 150);
}

// 처음 화면으로 돌아오면 필터와 카드 목록을 모두 초기 상태로 되돌립니다.
function resetFiltersToAll() {
  filterRequestId += 1;

  if (filterTimer) {
    window.clearTimeout(filterTimer);
    filterTimer = null;
  }

  activeFilter = "전체";
  cafeGrid.classList.remove("is-filtering");

  filterButtons.forEach((button) => {
    const isAllFilter = button.dataset.filter === "전체";
    button.classList.toggle("active", isAllFilter);
    button.setAttribute("aria-pressed", String(isAllFilter));
  });

  renderCafes(cafes);
}

filterButtons.forEach((button) => {
  button.addEventListener("click", () => {
    filterButtons.forEach((filterButton) => {
      const isActive = filterButton === button;
      filterButton.classList.toggle("active", isActive);
      filterButton.setAttribute("aria-pressed", String(isActive));
    });

    applyFilter(button.dataset.filter);
  });
});

// 모바일에서 누르는 동안 카드가 작아지는 상태를 명시적으로 관리합니다.
function clearPressedCard() {
  if (!pressedCard) return;
  pressedCard.classList.remove("is-pressed");
  pressedCard = null;
}

cafeGrid.addEventListener("pointerdown", (event) => {
  const card = event.target.closest(".cafe-card");
  if (!card) return;

  clearPressedCard();
  pressedCard = card;
  card.classList.add("is-pressed");
});

window.addEventListener("pointerup", clearPressedCard);
window.addEventListener("pointercancel", clearPressedCard);
window.addEventListener("blur", clearPressedCard);

function getDemoTags() {
  return ["분위기 조사 예정", "현장 확인 전"];
}

function populateDetailPanel(cafeIndex) {
  const cafe = cafes[cafeIndex];
  const floors = demoFloorData[cafeIndex];

  detailTitle.textContent = cafe.name;
  detailStatus.className = `status-badge ${getStatusClass(cafe.status)}`;
  detailStatus.textContent = cafe.status;
  detailCheckedTime.textContent = `마지막 확인 · ${cafe.checkedAt}`;
  detailDescription.textContent = cafe.description;
  detailCafeNumber.textContent = `CAFE ${String(cafeIndex + 1).padStart(2, "0")}`;

  detailTags.innerHTML = getDemoTags()
    .map((tag) => `<span class="atmosphere-tag">${tag}</span>`)
    .join("");

  detailFloorList.innerHTML = floors
    .map(
      (floor) => `
        <div class="floor-item">
          <span class="floor-item-name">${floor.name}</span>
          ${
            floor.note
              ? `<span class="floor-item-note">${floor.note}</span>`
              : `<span class="status-badge ${getStatusClass(floor.status)}">${floor.status}</span>`
          }
        </div>
      `,
    )
    .join("");
}

function lockPageScroll() {
  lockedScrollY = window.scrollY;
  document.body.classList.add("dialog-open");
  document.body.style.position = "fixed";
  document.body.style.top = `-${lockedScrollY}px`;
  document.body.style.width = "100%";
  document.body.style.overflow = "hidden";
}

function unlockPageScroll() {
  document.body.classList.remove("dialog-open");
  document.body.style.position = "";
  document.body.style.top = "";
  document.body.style.width = "";
  document.body.style.overflow = "";
  window.scrollTo(0, lockedScrollY);
}

function openDetailPanel(cafeIndex, trigger) {
  if (!cafes[cafeIndex]) return;

  if (dialogCloseTimer) {
    window.clearTimeout(dialogCloseTimer);
    dialogCloseTimer = null;
  }

  populateDetailPanel(cafeIndex);
  lastDialogTrigger = trigger;

  if (!isDialogOpen) {
    lockPageScroll();
  }

  isDialogOpen = true;
  detailLayer.hidden = false;
  detailPanel.style.removeProperty("--sheet-drag");

  const revealDetailPanel = () => {
    if (!isDialogOpen || detailLayer.classList.contains("is-open")) return;
    detailLayer.classList.add("is-open");
    window.setTimeout(() => detailCloseButton.focus({ preventScroll: true }), reduceMotion ? 0 : 80);
  };

  window.requestAnimationFrame(() => window.requestAnimationFrame(revealDetailPanel));
  window.setTimeout(revealDetailPanel, 50);
}

function closeDetailPanel({ restoreFocus = true, onClosed = null } = {}) {
  if (!isDialogOpen) return;

  isDialogOpen = false;
  detailLayer.classList.remove("is-open");
  detailPanel.classList.remove("is-dragging");

  const focusTarget = lastDialogTrigger;
  const finishClose = () => {
    detailLayer.hidden = true;
    detailPanel.style.removeProperty("--sheet-drag");
    unlockPageScroll();

    if (restoreFocus && focusTarget?.isConnected) {
      focusTarget.focus({ preventScroll: true });
    }

    dialogCloseTimer = null;
    if (typeof onClosed === "function") onClosed();
  };

  dialogCloseTimer = window.setTimeout(finishClose, reduceMotion ? 0 : 310);
}

// 카드 전체와 상세보기 버튼 모두 같은 상세 패널을 엽니다.
cafeGrid.addEventListener("click", (event) => {
  const card = event.target.closest(".cafe-card");
  if (!card) return;

  openDetailPanel(Number(card.dataset.cafeIndex), event.target.closest(".detail-button") || card);
});

cafeGrid.addEventListener("keydown", (event) => {
  if (event.target.closest(".detail-button")) return;
  if (event.key !== "Enter" && event.key !== " ") return;

  const card = event.target.closest(".cafe-card");
  if (!card) return;

  event.preventDefault();
  openDetailPanel(Number(card.dataset.cafeIndex), card);
});

detailCloseButton.addEventListener("click", closeDetailPanel);
detailLayer.querySelector("[data-dialog-close]").addEventListener("click", closeDetailPanel);

function getDialogFocusableElements() {
  return [...detailPanel.querySelectorAll("button, [href], [tabindex]:not([tabindex='-1'])")].filter(
    (element) => !element.disabled && element.getClientRects().length > 0,
  );
}

// Escape 닫기와 Tab 초점 순환을 한곳에서 처리합니다.
document.addEventListener("keydown", (event) => {
  if (!isDialogOpen) return;

  if (event.key === "Escape") {
    event.preventDefault();
    closeDetailPanel();
    return;
  }

  if (event.key !== "Tab") return;

  const focusableElements = getDialogFocusableElements();
  if (focusableElements.length === 0) {
    event.preventDefault();
    detailPanel.focus();
    return;
  }

  const firstElement = focusableElements[0];
  const lastElement = focusableElements[focusableElements.length - 1];

  if (event.shiftKey && document.activeElement === firstElement) {
    event.preventDefault();
    lastElement.focus();
  } else if (!event.shiftKey && document.activeElement === lastElement) {
    event.preventDefault();
    firstElement.focus();
  }
});

// 모바일 bottom sheet의 드래그 핸들을 아래로 당기면 닫습니다.
sheetDragZone.addEventListener("pointerdown", (event) => {
  if (!isDialogOpen || window.matchMedia("(min-width: 700px)").matches) return;

  isDraggingSheet = true;
  dragPointerId = event.pointerId;
  dragStartY = event.clientY;
  dragDistance = 0;
  detailPanel.classList.add("is-dragging");
  try {
    sheetDragZone.setPointerCapture(event.pointerId);
  } catch (error) {
    // 합성 이벤트 등 포인터 캡처가 불가능한 환경에서도 드래그 계산은 계속합니다.
  }
});

sheetDragZone.addEventListener("pointermove", (event) => {
  if (!isDraggingSheet || event.pointerId !== dragPointerId) return;

  dragDistance = Math.max(0, event.clientY - dragStartY);
  detailPanel.style.setProperty("--sheet-drag", `${dragDistance}px`);
});

function finishSheetDrag(event) {
  if (!isDraggingSheet || event.pointerId !== dragPointerId) return;

  isDraggingSheet = false;
  dragPointerId = null;
  detailPanel.classList.remove("is-dragging");

  if (dragDistance >= 70) {
    closeDetailPanel();
  } else {
    detailPanel.style.setProperty("--sheet-drag", "0px");
    window.setTimeout(() => detailPanel.style.removeProperty("--sheet-drag"), 300);
  }

  dragDistance = 0;
}

sheetDragZone.addEventListener("pointerup", finishSheetDrag);
sheetDragZone.addEventListener("pointercancel", finishSheetDrag);

// 향후 필요한 안내에만 호출할 수 있는 재사용 가능한 토스트 함수입니다.
function showToast(message, duration = 2500) {
  if (!message) return;

  if (toastTimer) {
    window.clearTimeout(toastTimer);
  }

  toast.textContent = message;
  toast.classList.remove("is-visible");

  const revealToast = () => {
    toast.classList.add("is-visible");
  };

  window.requestAnimationFrame(revealToast);
  window.setTimeout(revealToast, 40);

  toastTimer = window.setTimeout(() => {
    toast.classList.remove("is-visible");
  }, duration);
}

// 다음 단계에서 버튼과 연결할 수 있도록 전역에서도 사용할 수 있게 둡니다.
window.showKingoToast = showToast;

// 해시에 맞춰 시작 화면과 카페 목록 화면을 판별합니다.
function getViewFromHash() {
  return window.location.hash === "#cafes" ? "cafes" : "intro";
}

function getScreen(view) {
  return view === "cafes" ? cafesScreen : introScreen;
}

function getViewTitle(view) {
  return view === "cafes" ? cafesTitle : introTitle;
}

function setScreenAccessibility(screen, isActive) {
  screen.hidden = !isActive;
  screen.setAttribute("aria-hidden", String(!isActive));
  screen.inert = !isActive;
}

function clearScreenTransitionClasses(screen) {
  screen.classList.remove(
    "screen-enter",
    "screen-leave",
    "screen-transition-active",
    "from-back",
    "to-back",
    "is-transition-screen",
  );
  screen.style.removeProperty("top");
}

// 시작 화면으로 다시 돌아올 때도 여섯 요소의 순차 등장을 재생합니다.
function replayIntroEntrance() {
  if (introReadyTimer) window.clearTimeout(introReadyTimer);

  introScreen.classList.remove("is-intro-ready");
  if (reduceMotion) {
    introScreen.classList.add("is-intro-ready");
    return;
  }

  const revealIntro = () => introScreen.classList.add("is-intro-ready");
  window.requestAnimationFrame(() => window.requestAnimationFrame(revealIntro));

  // 백그라운드 탭 등에서 animation frame이 늦어져도 내용이 투명하게 남지 않게 합니다.
  introReadyTimer = window.setTimeout(revealIntro, 80);
}

function restartCafeCardAnimations() {
  const cards = [...cafeGrid.querySelectorAll(".cafe-card")];
  cards.forEach((card) => card.classList.remove("is-visible"));
  observeCards(cards);
}

function focusViewTitle(view) {
  const title = getViewTitle(view);
  window.setTimeout(() => title.focus({ preventScroll: true }), reduceMotion ? 0 : 40);
}

// URL을 직접 #cafes로 열어도 브라우저 뒤로가기가 시작 화면으로 이어지게 합니다.
function seedViewHistory() {
  if (window.history.state?.kingoView) return;

  const baseUrl = window.location.href.split("#")[0];
  if (window.location.hash === "#cafes") {
    window.history.replaceState({ kingoView: "intro" }, "", `${baseUrl}#intro`);
    window.history.pushState({ kingoView: "cafes" }, "", `${baseUrl}#cafes`);
    return;
  }

  const introUrl = window.location.hash === "#intro" ? `${baseUrl}#intro` : baseUrl;
  window.history.replaceState({ kingoView: "intro" }, "", introUrl);
}

function showViewImmediately(view, { focus = false, resetFilter = false } = {}) {
  if (viewTransitionTimer) {
    window.clearTimeout(viewTransitionTimer);
    viewTransitionTimer = null;
  }

  [introScreen, cafesScreen].forEach(clearScreenTransitionClasses);
  document.body.classList.remove("view-transitioning");

  const activeScreen = getScreen(view);
  const inactiveScreen = getScreen(view === "cafes" ? "intro" : "cafes");
  setScreenAccessibility(activeScreen, true);
  setScreenAccessibility(inactiveScreen, false);
  activeScreen.classList.add("is-current");
  inactiveScreen.classList.remove("is-current");

  currentView = view;
  pendingView = null;
  isViewTransitioning = false;
  rootElement.dataset.initialView = view;
  document.body.classList.toggle("view-intro", view === "intro");
  window.scrollTo(0, 0);

  if (resetFilter) resetFiltersToAll();
  if (view === "intro") replayIntroEntrance();
  else restartCafeCardAnimations();

  if (focus) focusViewTitle(view);
}

// 두 화면을 겹쳐 놓고 opacity와 transform만으로 짧게 전환합니다.
function transitionToView(view, { focus = true } = {}) {
  if (view === currentView || view === pendingView) return;

  if (isViewTransitioning) {
    showViewImmediately(view, { focus, resetFilter: view === "intro" });
    return;
  }

  isViewTransitioning = true;
  pendingView = view;

  const previousView = currentView;
  const sourceScreen = getScreen(previousView);
  const targetScreen = getScreen(view);
  const isReturning = view === "intro";
  const previousScrollY = previousView === "cafes" ? window.scrollY : 0;

  document.body.classList.add("view-transitioning");
  document.body.classList.remove("view-intro");
  setScreenAccessibility(targetScreen, true);
  sourceScreen.inert = true;

  sourceScreen.classList.add("is-transition-screen", "screen-leave");
  targetScreen.classList.add("is-transition-screen", "screen-enter");
  if (previousView === "cafes") sourceScreen.style.top = `-${previousScrollY}px`;
  if (isReturning) {
    sourceScreen.classList.add("to-back");
    targetScreen.classList.add("from-back");
    replayIntroEntrance();
  } else {
    restartCafeCardAnimations();
  }

  const startTransition = () => {
    sourceScreen.classList.add("screen-transition-active");
    targetScreen.classList.add("screen-transition-active");
  };

  window.requestAnimationFrame(() => window.requestAnimationFrame(startTransition));
  window.setTimeout(startTransition, 60);

  const finishTransition = () => {
    if (pendingView !== view) return;

    setScreenAccessibility(sourceScreen, false);
    setScreenAccessibility(targetScreen, true);
    sourceScreen.classList.remove("is-current");
    targetScreen.classList.add("is-current");
    clearScreenTransitionClasses(sourceScreen);
    clearScreenTransitionClasses(targetScreen);

    currentView = view;
    pendingView = null;
    isViewTransitioning = false;
    viewTransitionTimer = null;
    rootElement.dataset.initialView = view;
    document.body.classList.remove("view-transitioning");
    document.body.classList.toggle("view-intro", view === "intro");
    window.scrollTo(0, 0);

    if (view === "intro") resetFiltersToAll();

    if (focus) focusViewTitle(view);
  };

  viewTransitionTimer = window.setTimeout(finishTransition, reduceMotion ? 0 : 540);
}

function routeToCurrentHash() {
  const requestedView = getViewFromHash();
  if (requestedView === currentView || requestedView === pendingView) return;

  if (isDialogOpen) {
    closeDetailPanel({
      restoreFocus: false,
      onClosed: () => transitionToView(requestedView),
    });
    return;
  }

  transitionToView(requestedView);
}

enterCafesButton.addEventListener("click", () => {
  if (currentView === "cafes" || isViewTransitioning) return;
  window.history.pushState({ kingoView: "cafes" }, "", "#cafes");
  transitionToView("cafes");
});

backToIntroButton.addEventListener("click", () => {
  if (currentView !== "cafes" || isViewTransitioning) return;
  window.history.back();
});

window.addEventListener("popstate", routeToCurrentHash);
window.addEventListener("hashchange", routeToCurrentHash);

// 카드 데이터는 미리 만들되, 현재 해시에 해당하는 화면만 표시합니다.
seedViewHistory();
renderCafes(cafes);
showViewImmediately(getViewFromHash());
