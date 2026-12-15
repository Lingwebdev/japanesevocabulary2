const wordCards = document.getElementById("word-cards");
const chooseButton = document.getElementById("choose-button");
const showButton = document.getElementById("show-button");
const guessStatus = document.getElementById("guess-status");
const modeSelect = document.getElementById("mode-select");
const guessPage = document.getElementById("guess-page");
const matchingPage = document.getElementById("matching-page");
const pageTitle = document.getElementById("page-title");

const hiraganaList = document.getElementById("hiragana-list");
const kanjiList = document.getElementById("kanji-list");
const matchingBoard = document.getElementById("matching-board");
const matchLines = document.getElementById("match-lines");
const newRoundButton = document.getElementById("new-round-button");
const checkButton = document.getElementById("check-button");
const matchStatus = document.getElementById("match-status");

let vocabulary = [];
let currentWords = [];
let meaningsVisible = false;
let matchWords = [];
let rightOrder = [];
let selectedLeft = null;
let selectedRight = null;
let matches = new Map(); // left word index -> right word index
let checked = false;
let guessAutoRunning = false;
let matchAutoRunning = false;
let guessAutoToken = 0;
let matchAutoToken = 0;
let autoDrawingLine = false;
const guessAutoButton = document.getElementById("guess-auto-button");
const matchAutoButton = document.getElementById("match-auto-button");

// Escape vocabulary text before inserting it into the page.
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>\"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#039;"
  })[character]);
}

// A small built-in fallback lets the page show sample words even when it is
// opened directly as a file and the browser blocks fetch() for the JSON file.
const fallbackVocabulary = [
  { Kanji: "中国人", Hiragana: "ちゅうごくじん", Romaji: "chuugokujin", Meaning: "Chinese person", Sound: "中国人.mp3" },
  { Kanji: "日本人", Hiragana: "にほんじん", Romaji: "nihonjin", Meaning: "Japanese person", Sound: "日本人.mp3" },
  { Kanji: "韓国人", Hiragana: "かんこくじん", Romaji: "kankokujin", Meaning: "Korean person", Sound: "韓国人.mp3" },
  { Kanji: "学生", Hiragana: "がくせい", Romaji: "gakusei", Meaning: "student", Sound: "学生.mp3" },
  { Kanji: "先生", Hiragana: "せんせい", Romaji: "sensei", Meaning: "teacher", Sound: "先生.mp3" },
  { Kanji: "会社員", Hiragana: "かいしゃいん", Romaji: "kaishain", Meaning: "company employee", Sound: "会社員.mp3" }
];

async function loadVocabulary() {
  let usingFallback = false;
  try {
    const response = await fetch(new URL("japanese_vocabulary.json", document.baseURI));
    if (!response.ok) throw new Error(`Could not load vocabulary file (${response.status}).`);
    const data = await response.json();
    const loaded = Array.isArray(data) ? data : data.vocabulary;
    if (!Array.isArray(loaded) || loaded.length === 0) {
      throw new Error('The JSON file must contain a non-empty "vocabulary" array.');
    }
    vocabulary = loaded;
  } catch (error) {
    vocabulary = fallbackVocabulary;
    usingFallback = true;
  }

  chooseThreeWords();
  startMatchRound();
  if (usingFallback) {
    guessStatus.textContent = "Sample vocabulary loaded. To use your own JSON data, open this site through a web server and keep japanese_vocabulary.json beside index.html.";
  }
}

function shuffle(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

// Guess-the-meaning mode
function chooseThreeWords() {
  if (!vocabulary.length) return;
  currentWords = shuffle(vocabulary).slice(0, Math.min(3, vocabulary.length));
  meaningsVisible = false;
  renderGuessCards();
  guessStatus.textContent = currentWords.length < 3
    ? `There are only ${currentWords.length} word(s) in the vocabulary file. Add more words to practise three at a time.`
    : "Think about the meanings before revealing the answers.";
  showButton.disabled = guessAutoRunning;
  showButton.textContent = "◉ Show Meanings";
}

function renderGuessCards() {
  wordCards.innerHTML = currentWords.map(word => {
    const details = meaningsVisible ? `
      <div class="answer-details">
        <div class="answer-kanji" lang="ja">${escapeHtml(word.Kanji ?? "—")}</div>
        <div class="answer-romaji">${escapeHtml(word.Romaji ?? "—")}</div>
        <div class="answer-meaning">${escapeHtml(word.Meaning ?? "—")}</div>
        <div class="answer-sound">${renderSound(word.Sound)}</div>
      </div>` : "";
    return `<article class="word-card">
      <div class="hiragana" lang="ja">${escapeHtml(word.Hiragana ?? "")}</div>
      ${details}
    </article>`;
  }).join("");
}

function renderSound(filename) {
  if (!filename) return "No audio file";
  const safeName = String(filename).replace(/\\/g, "/").split("/").pop();
  return `<button class="sound-button" type="button" data-sound="${escapeHtml(safeName)}">▶ Play</button>`;
}

function showMeanings() {
  if (!currentWords.length) return;
  meaningsVisible = !meaningsVisible;
  renderGuessCards();
  showButton.textContent = meaningsVisible ? "◉ Hide Meanings" : "◉ Show Meanings";
  guessStatus.textContent = meaningsVisible
    ? "Here are the answers. Listen to each word to practise its pronunciation."
    : "Meanings hidden. Try to remember the answers.";
}

function playSound(filename) {
  const audio = new Audio(`sounds/${encodeURIComponent(filename)}`);
  audio.play().catch(() => {
    guessStatus.textContent = `Audio file not found or could not be played: sounds/${filename}`;
  });
}

// Matching game
function startMatchRound() {
  if (vocabulary.length < 5) {
    matchStatus.textContent = "Add at least five vocabulary entries to japanese_vocabulary.json to play the matching game.";
    hiraganaList.innerHTML = "";
    kanjiList.innerHTML = "";
    matchLines.innerHTML = "";
    checkButton.disabled = true;
    return;
  }

  matchWords = shuffle(vocabulary).slice(0, 5);
  rightOrder = shuffle(matchWords.map((_, index) => index));
  selectedLeft = null;
  selectedRight = null;
  matches = new Map();
  checked = false;
  checkButton.textContent = "✓ Check Answer";
  checkButton.disabled = false;
  renderMatchBoard();
  matchStatus.textContent = "Make all five matches, then check your answers.";
}

function renderMatchBoard() {
  hiraganaList.innerHTML = matchWords.map((word, index) => `
    <button class="match-item ${matches.has(index) ? "matched" : ""} ${selectedLeft === index ? "selected" : ""}"
      type="button" data-side="left" data-index="${index}" ${checked ? "disabled" : ""}>
      ${escapeHtml(word.Hiragana ?? "—")}
    </button>`).join("");

  kanjiList.innerHTML = rightOrder.map((wordIndex, position) => {
    const matched = [...matches.values()].includes(position);
    return `<button class="match-item ${matched ? "matched" : ""} ${selectedRight === position ? "selected" : ""}"
      type="button" data-side="right" data-index="${position}" ${checked ? "disabled" : ""}>
      ${escapeHtml(matchWords[wordIndex].Kanji ?? "—")}
    </button>`;
  }).join("");

  requestAnimationFrame(drawMatchLines);
}

function chooseMatchItem(side, index) {
  if (checked) return;
  if (side === "left") {
    if (matches.has(index)) {
      matchStatus.textContent = "That Hiragana is already matched. Select another one, or choose its connected Kanji to change the match.";
      return;
    }
    selectedLeft = index;
  } else {
    const alreadyUsedBy = [...matches.entries()].find(([, rightPosition]) => rightPosition === index);
    if (alreadyUsedBy) {
      matches.delete(alreadyUsedBy[0]);
    }
    selectedRight = index;
  }

  if (selectedLeft !== null && selectedRight !== null) {
    // If the selected left was previously matched, replace that connection.
    for (const [leftIndex, rightPosition] of matches.entries()) {
      if (rightPosition === selectedRight || leftIndex === selectedLeft) matches.delete(leftIndex);
    }
    matches.set(selectedLeft, selectedRight);
    selectedLeft = null;
    selectedRight = null;
    matchStatus.textContent = `${matches.size} of 5 pairs matched.`;
  } else {
    matchStatus.textContent = side === "left"
      ? "Now select the matching Kanji on the right."
      : "Now select the matching Hiragana on the left.";
  }
  renderMatchBoard();
}

function drawMatchLines(animateLatest = false) {
  if (!matchingBoard || !matchLines) return;
  const boardRect = matchingBoard.getBoundingClientRect();
  matchLines.setAttribute("viewBox", `0 0 ${boardRect.width} ${boardRect.height}`);
  matchLines.setAttribute("width", boardRect.width);
  matchLines.setAttribute("height", boardRect.height);
  matchLines.innerHTML = "";

  for (const [leftIndex, rightPosition] of matches.entries()) {
    const left = hiraganaList.querySelector(`[data-index="${leftIndex}"]`);
    const right = kanjiList.querySelector(`[data-index="${rightPosition}"]`);
    if (!left || !right) continue;
    const leftRect = left.getBoundingClientRect();
    const rightRect = right.getBoundingClientRect();
    const x1 = leftRect.right - boardRect.left;
    const y1 = leftRect.top + leftRect.height / 2 - boardRect.top;
    const x2 = rightRect.left - boardRect.left;
    const y2 = rightRect.top + rightRect.height / 2 - boardRect.top;
    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    line.setAttribute("x1", x1);
    line.setAttribute("y1", y1);
    line.setAttribute("x2", x2);
    line.setAttribute("y2", y2);
    line.setAttribute("class", "match-line");
    if (checked) {
      const correct = matchWords[leftIndex] === matchWords[rightOrder[rightPosition]];
      line.classList.add(correct ? "correct-line" : "incorrect-line");
    }
    matchLines.appendChild(line);
    if (animateLatest && autoDrawingLine && leftIndex === matchWords.length - 1) {
      // The autoplay loop animates the newest connection after it is added.
    }
  }
  if (animateLatest && autoDrawingLine && matchLines.lastElementChild) {
    const line = matchLines.lastElementChild;
    const x1 = Number(line.getAttribute("x1"));
    const y1 = Number(line.getAttribute("y1"));
    const x2 = Number(line.getAttribute("x2"));
    const y2 = Number(line.getAttribute("y2"));
    const length = Math.hypot(x2 - x1, y2 - y1);
    line.style.strokeDasharray = String(length);
    line.style.strokeDashoffset = String(length);
    line.style.transition = "stroke-dashoffset 3s linear";
    requestAnimationFrame(() => { line.style.strokeDashoffset = "0"; });
  }
}

function checkMatches() {
  if (checked) {
    // "Match again" restores the same five words and same right-hand order,
    // while clearing all connections so the learner can try again.
    matches.clear();
    selectedLeft = null;
    selectedRight = null;
    checked = false;
    checkButton.textContent = "✓ Check Answer";
    renderMatchBoard();
    matchStatus.textContent = "Same round reset. Match the five pairs again.";
    return;
  }

  if (matches.size !== 5) {
    matchStatus.textContent = `You have matched ${matches.size} of 5 pairs. Complete all five matches before checking.`;
    return;
  }

  checked = true;
  let correctCount = 0;
  for (const [leftIndex, rightPosition] of matches.entries()) {
    if (matchWords[leftIndex] === matchWords[rightOrder[rightPosition]]) correctCount++;
  }
  checkButton.textContent = "↻ Match Again";
  renderMatchBoard();
  matchStatus.textContent = correctCount === 5
    ? "Excellent! All five matches are correct. Click “Match Again” to try this round again."
    : `${correctCount} out of 5 are correct. Green lines are correct; red lines need another look. Click “Match Again” to retry this same round.`;
}

// Auto-play helpers. Each mode has its own toggle; turning it off invalidates
// any pending wait so the sequence stops immediately.
function wait(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }

function updateAutoButton(button, running) {
  button.textContent = running ? "Ⅱ Auto Play: On" : "▶ Auto Play: Off";
  button.classList.toggle("is-on", running);
  button.setAttribute("aria-pressed", String(running));
}

async function runGuessAuto(token) {
  while (guessAutoRunning && token === guessAutoToken) {
    chooseThreeWords();
    showButton.disabled = true;
    await wait(10000);
    if (!guessAutoRunning || token !== guessAutoToken) break;
    if (!meaningsVisible) showMeanings();
    await wait(10000);
    if (!guessAutoRunning || token !== guessAutoToken) break;
  }
}

function toggleGuessAuto() {
  guessAutoRunning = !guessAutoRunning;
  guessAutoToken++;
  updateAutoButton(guessAutoButton, guessAutoRunning);
  if (guessAutoRunning) {
    showButton.disabled = true;
    chooseButton.disabled = true;
    runGuessAuto(guessAutoToken);
    guessStatus.textContent = "Auto Play: new words appear, meanings are revealed after 5 seconds, then the next round begins 10 seconds later.";
  } else {
    showButton.disabled = false;
    chooseButton.disabled = false;
    guessStatus.textContent = "Auto Play stopped. You can continue practising manually.";
  }
}

function sleepForMatch(ms, token) {
  return wait(ms).then(() => matchAutoRunning && token === matchAutoToken);
}

async function runMatchAuto(token) {
  while (matchAutoRunning && token === matchAutoToken) {
    startMatchRound();
    newRoundButton.disabled = true;
    checkButton.disabled = true;
    for (let leftIndex = 0; leftIndex < 5; leftIndex++) {
      if (!(await sleepForMatch(2000, token))) return;
      const correctPosition = rightOrder.indexOf(leftIndex);
      selectedLeft = leftIndex;
      renderMatchBoard();
      matchStatus.textContent = `Auto Play: selecting ${matchWords[leftIndex].Hiragana}…`;
      if (!(await sleepForMatch(2000, token))) return;
      selectedRight = correctPosition;
      matches.set(leftIndex, correctPosition);
      selectedLeft = null;
      selectedRight = null;
      renderMatchBoard();
      autoDrawingLine = true;
      await new Promise(resolve => requestAnimationFrame(() => {
        drawMatchLines(true);
        resolve();
      }));
      if (!(await sleepForMatch(3000, token))) return;
      autoDrawingLine = false;
      if (leftIndex < 4 && !(await sleepForMatch(2000, token))) return;
    }
    if (!matchAutoRunning || token !== matchAutoToken) break;
    checked = true;
    checkButton.textContent = "↻ Match Again";
    renderMatchBoard();
    matchStatus.textContent = "Auto Play completed all five correct matches. A new round will begin in 4 seconds.";
    await wait(4000);
    if (!matchAutoRunning || token !== matchAutoToken) break;
  }
}

function toggleMatchAuto() {
  matchAutoRunning = !matchAutoRunning;
  matchAutoToken++;
  updateAutoButton(matchAutoButton, matchAutoRunning);
  if (matchAutoRunning) {
    newRoundButton.disabled = true;
    checkButton.disabled = true;
    hiraganaList.style.pointerEvents = "none";
    kanjiList.style.pointerEvents = "none";
    matchStatus.textContent = "Auto Play: each pair is selected with timed pauses and a 3-second animated line.";
    runMatchAuto(matchAutoToken);
  } else {
    autoDrawingLine = false;
    selectedLeft = null;
    selectedRight = null;
    newRoundButton.disabled = false;
    checkButton.disabled = checked;
    hiraganaList.style.pointerEvents = "";
    kanjiList.style.pointerEvents = "";
    renderMatchBoard();
    matchStatus.textContent = "Auto Play stopped. You can continue matching manually.";
  }
}

// Mode and events
modeSelect.addEventListener("change", () => {
  if (guessAutoRunning) toggleGuessAuto();
  if (matchAutoRunning) toggleMatchAuto();
  const matching = modeSelect.value === "matching";
  guessPage.hidden = matching;
  matchingPage.hidden = !matching;
  pageTitle.textContent = matching ? "Matching Game" : "Guess the Meaning";
  if (matching && !matchWords.length) startMatchRound();
  requestAnimationFrame(drawMatchLines);
});

chooseButton.addEventListener("click", chooseThreeWords);
showButton.addEventListener("click", showMeanings);
guessAutoButton.addEventListener("click", toggleGuessAuto);
matchAutoButton.addEventListener("click", toggleMatchAuto);
wordCards.addEventListener("click", event => {
  const button = event.target.closest(".sound-button");
  if (button) playSound(button.dataset.sound);
});

hiraganaList.addEventListener("click", event => {
  const item = event.target.closest(".match-item");
  if (item) chooseMatchItem("left", Number(item.dataset.index));
});
kanjiList.addEventListener("click", event => {
  const item = event.target.closest(".match-item");
  if (item) chooseMatchItem("right", Number(item.dataset.index));
});
newRoundButton.addEventListener("click", startMatchRound);
checkButton.addEventListener("click", checkMatches);
window.addEventListener("resize", () => requestAnimationFrame(drawMatchLines));

loadVocabulary();
