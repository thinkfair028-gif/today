const state = {
  attendees: [],
  headcount: 0,
  manualHeadcount: false,
  exclusions: [],
  candidates: [],
  selected: null,
  reservationConfirmed: false,
};

const $ = (id) => document.getElementById(id);

const attendeeInput = $("attendeeInput");
const headcountInput = $("headcountInput");
const excludeInput = $("excludeInput");
const dateInput = $("dateInput");
const timeInput = $("timeInput");
const recommendButton = $("recommendButton");
const candidateList = $("candidateList");
const candidateNotice = $("candidateNotice");
const reservationPanel = $("reservationPanel");
const messageDraft = $("messageDraft");
const copyButton = $("copyButton");
const copyResult = $("copyResult");

const today = new Date();
dateInput.value = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

function parseList(value) {
  return value
    .split(/[\n,]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function normalizeExclusion(value) {
  return value
    .replaceAll("제외", "")
    .split(/[,/]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function setStep(id, label, done) {
  const node = $(id);
  node.textContent = label;
  node.classList.toggle("done", done);
}

function updateAttendees() {
  state.attendees = parseList(attendeeInput.value);
  if (!state.manualHeadcount) {
    state.headcount = state.attendees.length;
    headcountInput.value = String(state.headcount);
  }

  const hint = $("attendeeHint");
  if (state.headcount < 1) {
    hint.textContent = "참석자 이름을 1명 이상 입력해야 식당을 찾을 수 있습니다.";
    hint.classList.add("error");
    setStep("attendeeState", "미완료", false);
  } else {
    hint.textContent = `${state.headcount}명이 계산되었습니다. 필요하면 인원만 직접 고칠 수 있습니다.`;
    hint.classList.remove("error");
    setStep("attendeeState", "완료", true);
  }
  updateOverallStatus();
}

function updateHeadcountManually() {
  const manualCount = Number(headcountInput.value);
  state.manualHeadcount = true;
  state.headcount = manualCount;

  const hint = $("attendeeHint");
  if (manualCount < 1) {
    hint.textContent = "참석 인원은 1명 이상이어야 합니다.";
    hint.classList.add("error");
    setStep("attendeeState", "미완료", false);
  } else {
    hint.textContent = `${manualCount}명으로 직접 수정되었습니다.`;
    hint.classList.remove("error");
    setStep("attendeeState", "완료", true);
  }
  updateOverallStatus();
}

function updateConditions() {
  state.exclusions = normalizeExclusion(excludeInput.value);
  $("conditionHint").textContent = state.exclusions.length
    ? `제외 조건: ${state.exclusions.join(", ")}`
    : "제외 음식 없음 상태로 네이버 지도 식당을 검색합니다.";
  setStep("conditionState", "완료", true);
  updateOverallStatus();
}

async function recommendRestaurants() {
  updateConditions();
  updateAttendees();

  if (state.headcount < 1) {
    candidateNotice.textContent = "참석자를 먼저 입력해주세요.";
    candidateNotice.classList.add("error");
    candidateList.innerHTML = "";
    return;
  }

  if (window.location.protocol === "file:") {
    candidateNotice.textContent =
      "실제 네이버 지도 데이터를 보려면 server.js로 앱을 실행해야 합니다. 파일을 직접 연 상태에서는 네이버 API를 호출할 수 없습니다.";
    candidateNotice.classList.add("error");
    candidateList.innerHTML = "";
    setStep("candidateState", "연결 필요", false);
    return;
  }

  state.selected = null;
  state.reservationConfirmed = false;
  state.candidates = [];
  messageDraft.value = "";
  copyButton.disabled = true;
  copyResult.textContent = "";
  candidateList.innerHTML = "";
  candidateNotice.classList.remove("error");
  candidateNotice.textContent = "네이버 지도에서 실제 식당 후보를 가져오는 중입니다.";
  recommendButton.disabled = true;
  setStep("candidateState", "검색 중", false);
  setStep("messageState", "대기", false);
  renderReservation();

  try {
    const params = new URLSearchParams({
      exclude: state.exclusions.join(","),
      time: timeInput.value,
      headcount: String(state.headcount),
    });
    const response = await fetch(`/api/restaurants?${params.toString()}`);
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "네이버 지도 데이터를 가져오지 못했습니다.");
    }

    state.candidates = data.restaurants;
    renderCandidates(data.source);
  } catch (error) {
    candidateNotice.textContent = error.message;
    candidateNotice.classList.add("error");
    setStep("candidateState", "검색 실패", false);
  } finally {
    recommendButton.disabled = false;
    updateOverallStatus();
  }
}

function renderCandidates(source) {
  candidateList.innerHTML = "";
  candidateNotice.classList.remove("error");

  if (!state.candidates.length) {
    candidateNotice.textContent =
      "네이버 지도에서 조건에 맞는 후보를 찾지 못했습니다. 제외 조건을 줄이거나 검색어를 넓혀보세요.";
    candidateNotice.classList.add("error");
    setStep("candidateState", "후보 없음", false);
    return;
  }

  candidateNotice.textContent = `${source || "네이버 지역검색 API"}에서 가져온 실제 식당 ${state.candidates.length}곳입니다. 주차와 룸은 네이버 지도 상세에서 최종 확인해주세요.`;
  setStep("candidateState", "추천 완료", true);

  state.candidates.forEach((restaurant, index) => {
    const card = document.createElement("section");
    card.className = "candidate-card";
    if (state.selected?.id === restaurant.id) card.classList.add("selected");
    card.innerHTML = `
      <div>
        <div class="rank">${index + 1}순위</div>
        <h3>${escapeHtml(restaurant.name)}</h3>
        <p class="meta">${escapeHtml(restaurant.category || "식당")} · ${escapeHtml(restaurant.phone || "전화번호 확인 필요")}</p>
      </div>
      <div class="tag-row">
        <span class="tag good">네이버 지도 결과</span>
        <span class="tag warn">주차 상세 확인</span>
        <span class="tag warn">룸 상세 확인</span>
      </div>
      <p class="meta"><strong>주소</strong><br>${escapeHtml(restaurant.address || restaurant.roadAddress || "주소 확인 필요")}</p>
      <p class="meta"><strong>대표 정보</strong><br>${escapeHtml(restaurant.category || "네이버 지도 상세에서 메뉴 확인")}</p>
      <div class="details">
        <strong>추천 이유</strong><br>${escapeHtml(buildReason(restaurant))}
        <br><br><strong>판단 근거</strong><br>${escapeHtml(restaurant.evidence)}
      </div>
      <button class="secondary-action" type="button" data-select="${restaurant.id}">이 식당 선택</button>
    `;
    candidateList.appendChild(card);
  });

  candidateList.querySelectorAll("[data-select]").forEach((button) => {
    button.addEventListener("click", () => selectRestaurant(button.dataset.select));
  });
}

function buildReason(restaurant) {
  const exclusionText = state.exclusions.length
    ? `제외 조건(${state.exclusions.join(", ")})을 검색어에 반영했습니다.`
    : "제외 음식 조건 없이 검색했습니다.";
  return `공정거래위원회 주변 네이버 지도 식당 결과입니다. ${exclusionText} 주차와 룸은 네이버 지도 상세 페이지에서 최종 확인이 필요합니다.`;
}

function selectRestaurant(id) {
  state.selected = state.candidates.find((restaurant) => restaurant.id === id);
  state.reservationConfirmed = false;
  setStep("candidateState", "식당 선택 완료", true);
  setStep("reservationState", "확인 필요", false);
  renderCandidates("네이버 지역검색 API");
  renderReservation();
  updateOverallStatus();
}

function renderReservation() {
  if (!state.selected) {
    reservationPanel.innerHTML = `<p class="empty">식당을 선택하면 최종 확인 정보가 표시됩니다.</p>`;
    setStep("reservationState", "대기", false);
    return;
  }

  const restaurant = state.selected;
  reservationPanel.innerHTML = `
    <div class="confirm-grid">
      <div class="confirm-item"><span>식당명</span><strong>${escapeHtml(restaurant.name)}</strong></div>
      <div class="confirm-item"><span>날짜</span><strong>${dateInput.value}</strong></div>
      <div class="confirm-item"><span>시간</span><strong>${timeInput.value}</strong></div>
      <div class="confirm-item"><span>인원</span><strong>${state.headcount}명</strong></div>
      <div class="confirm-item"><span>위치</span><strong>${escapeHtml(restaurant.roadAddress || restaurant.address || "확인 필요")}</strong></div>
      <div class="confirm-item"><span>조건</span><strong>주차 · 룸 최종 확인 필요</strong></div>
    </div>
    <div class="reservation-actions">
      <a class="secondary-action link-button" href="${restaurant.naverUrl}" target="_blank" rel="noreferrer">네이버 지도에서 상세 확인</a>
      <button class="primary-action" id="confirmReservationButton" type="button">팀장이 최종 확인 완료</button>
      <button class="text-action" id="failReservationButton" type="button">예약 실패 사유 보기</button>
    </div>
    <div class="failure-box">이 도구는 실제 예약을 확정하지 않습니다. 네이버 지도 상세에서 주차, 룸, 예약 가능 시간을 확인한 뒤 팀장이 직접 확정해야 합니다.</div>
  `;

  reservationPanel.querySelector("#confirmReservationButton").addEventListener("click", confirmReservation);
  reservationPanel.querySelector("#failReservationButton").addEventListener("click", showFailureReason);
}

function showFailureReason() {
  const reasons = [
    "네이버 로그인이 필요함",
    "해당 식당이 네이버 예약을 지원하지 않음",
    "선택한 시간에 예약 가능한 자리가 없음",
    "룸 예약은 전화 문의만 가능함",
    "주차 또는 룸 정보가 네이버 지도 상세에 명확하지 않음",
  ];
  const existing = reservationPanel.querySelector(".failure-box");
  if (existing) existing.remove();
  const box = document.createElement("div");
  box.className = "failure-box";
  box.innerHTML = `<strong>예약 실패 시 확인할 항목</strong><br>${reasons.map((reason) => `- ${escapeHtml(reason)}`).join("<br>")}`;
  reservationPanel.appendChild(box);
}

function confirmReservation() {
  state.reservationConfirmed = true;
  setStep("reservationState", "확인 완료", true);
  buildMessageDraft();
  updateOverallStatus();
}

function buildMessageDraft() {
  const restaurant = state.selected;
  const attendees = state.attendees.length ? state.attendees.join(", ") : `${state.headcount}명`;
  const meetingTime = getMeetingTime(timeInput.value);
  messageDraft.value = `[${dateInput.value} 식사 안내]

아래 식당으로 예약을 진행합니다.

- 시간: ${timeInput.value}
- 장소: ${restaurant.name}
- 위치: ${restaurant.roadAddress || restaurant.address || "네이버 지도 상세 확인"}
- 참석자: ${attendees}
- 이동 기준: 공정거래위원회 출발
- 모이는 장소: ${meetingTime}까지 1층 로비
- 주차: 네이버 지도 상세에서 최종 확인
- 룸: 네이버 지도 상세에서 최종 확인

시간 맞춰 모여주세요.`;
  copyButton.disabled = false;
  setStep("messageState", "작성 완료", true);
}

function getMeetingTime(time) {
  const [hour, minute] = time.split(":").map(Number);
  const date = new Date();
  date.setHours(hour, minute - 15, 0, 0);
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

async function copyDraft() {
  if (!messageDraft.value.trim()) return;
  try {
    await navigator.clipboard.writeText(messageDraft.value);
    copyResult.textContent = "복사되었습니다.";
  } catch {
    messageDraft.select();
    document.execCommand("copy");
    copyResult.textContent = "복사되었습니다.";
  }
}

function updateOverallStatus() {
  const ready =
    state.headcount > 0 &&
    state.candidates.length > 0 &&
    state.selected &&
    state.reservationConfirmed &&
    messageDraft.value.trim();
  const status = $("overallStatus");
  status.textContent = ready ? "공지 작성 완료" : "예약 준비 중";
  status.classList.toggle("done", Boolean(ready));
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

attendeeInput.addEventListener("input", updateAttendees);
headcountInput.addEventListener("input", updateHeadcountManually);
excludeInput.addEventListener("input", updateConditions);
recommendButton.addEventListener("click", recommendRestaurants);
copyButton.addEventListener("click", copyDraft);
dateInput.addEventListener("change", () => {
  if (state.selected) renderReservation();
  if (state.reservationConfirmed) buildMessageDraft();
});
timeInput.addEventListener("change", () => {
  if (state.selected) renderReservation();
  if (state.reservationConfirmed) buildMessageDraft();
});

updateAttendees();
updateConditions();
