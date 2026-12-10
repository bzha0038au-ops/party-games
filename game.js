"use strict";

function shuffle(items, random = Math.random) {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
  }
  return shuffled;
}

const take = (bank, category) => category === "mix" ? Object.values(bank).flat() : bank[category];

function maxSpies(count) {
  if (count >= 8) return 3;
  if (count >= 5) return 2;
  return 1;
}

function newRound(count, pair, random = Math.random, spyCount = 1) {
  const players = Array.from({ length: count }, (_, index) => index + 1);
  const unassigned = [...players];
  const slots = Math.max(1, Math.min(spyCount, maxSpies(count)));
  const spies = Array.from({ length: slots }, () => {
    const index = Math.floor(random() * unassigned.length);
    return unassigned.splice(index, 1)[0];
  }).sort((first, second) => first - second);
  const split = random() < .5 ? pair : [pair[1], pair[0]];
  return { n: count, spies, split, alive: players, current: 1, phase: "deal", last: null };
}

function eliminate(round, player) {
  if (!round.alive.includes(player)) return;
  round.alive = round.alive.filter(number => number !== player);
  round.last = player;
  const spiesLeft = round.alive.filter(number => round.spies.includes(number)).length;
  const civiliansLeft = round.alive.length - spiesLeft;
  round.phase = spiesLeft === 0 || spiesLeft >= civiliansLeft ? "result" : "discuss";
}

function makeDeck(items) {
  let cards = [];
  let last;
  return {
    reset() { cards = []; },
    next() {
      if (!cards.length) {
        cards = shuffle(items);
        if (cards.length > 1 && cards.at(-1) === last) {
          const tail = cards.length - 1;
          [cards[0], cards[tail]] = [cards[tail], cards[0]];
        }
      }
      last = cards.pop();
      return last;
    }
  };
}

if (typeof module !== "undefined") module.exports = { shuffle, take, maxSpies, newRound, eliminate, makeDeck };

if (typeof document !== "undefined") {
  const el = id => document.getElementById(id);
  const speechStatus = el("speech-status");
  const synth = window.speechSynthesis;
  let speaking;

  function stopSpeech() {
    speaking = null;
    synth?.cancel();
    speechStatus.hidden = true;
  }

  function speak(word) {
    stopSpeech();
    if (!word) return;
    const unavailable = () => {
      speechStatus.textContent = "暂时无法朗读。请检查浏览器或设备的中文语音设置。";
      speechStatus.hidden = false;
    };
    if (!synth || typeof window.SpeechSynthesisUtterance !== "function") {
      unavailable();
      return;
    }
    const voices = synth.getVoices();
    const mandarin = voices.find(voice => /^zh[-_](CN|Hans)([-_]|$)/i.test(voice.lang))
      || voices.find(voice => /^(zh[-_]TW|zh|cmn)$/i.test(voice.lang));
    const message = new SpeechSynthesisUtterance(word);
    message.lang = mandarin?.lang || "zh-CN";
    if (mandarin) message.voice = mandarin;
    message.rate = .85;
    message.onerror = () => {
      if (speaking === message) unavailable();
    };
    speaking = message;
    synth.speak(message);
  }

  function pictureMarkup(word) {
    const { columns, rows } = PICTURE_GRID;
    return (PICTURES[word] || []).map(index => {
      const x = index % columns * 100 / (columns - 1);
      const y = Math.floor(index / columns) * 100 / (rows - 1);
      const size = columns * 100 + "% " + rows * 100 + "%";
      const position = x + "% " + y + "%";
      return '<span class="picture-glyph" style="background-size:' + size +
        ';background-position:' + position + '"></span>';
    }).join("");
  }

  function setPicture(node, word) {
    node.innerHTML = pictureMarkup(word);
    node.hidden = !node.firstChild;
    node.setAttribute("aria-hidden", "true");
  }

  const guessDeck = makeDeck(take(BANK.guess, "mix"));
  const guessFlip = el("guess-flip");
  const guessFace = el("guess-face");
  const guessWord = el("guess-word");
  const guessSpeak = el("guess-speak");
  let currentGuess;

  function nextGuess() {
    stopSpeech();
    currentGuess = guessDeck.next();
    guessFlip.classList.add("skip-flip");
    guessFlip.classList.remove("face-up");
    guessFlip.setAttribute("aria-label", "翻开猜词卡");
    guessFace.setAttribute("aria-hidden", "true");
    guessWord.textContent = "";
    setPicture(el("guess-picture"), "");
    guessSpeak.hidden = true;
    void guessFlip.offsetWidth;
    guessFlip.classList.remove("skip-flip");
  }

  guessFlip.onclick = () => {
    if (guessFlip.classList.contains("face-up")) return;
    guessWord.textContent = currentGuess;
    setPicture(el("guess-picture"), currentGuess);
    guessFace.removeAttribute("aria-hidden");
    guessFlip.setAttribute("aria-label", "题目：" + currentGuess);
    guessFlip.classList.add("face-up");
    guessSpeak.hidden = false;
  };
  guessSpeak.onclick = () => speak(guessWord.textContent);
  el("draw").onclick = nextGuess;
  el("reset-guess").onclick = () => {
    guessDeck.reset();
    nextGuess();
  };

  const spyDeck = makeDeck(take(BANK.spy, "mix"));
  const spyStage = el("spy-stage");
  const quitDialog = el("quit-dialog");
  let personCount = 3;
  let spyCount = 1;
  let round = null;

  function startSpy() {
    round = newRound(personCount, spyDeck.next(), Math.random, spyCount);
    renderSpy();
  }

  const button = (id, label, style = "primary") =>
    '<button id="' + id + '" class="' + style + '" type="button">' + label + '</button>';
  const choice = (name, value, label, checked = false) =>
    '<label class="choice"><input type="radio" name="' + name + '" value="' + value + '"' +
    (checked ? " checked" : "") + '><span>' + label + '</span></label>';

  function renderSpyOptions() {
    const limit = maxSpies(personCount);
    spyCount = Math.min(spyCount, limit);
    el("spy-roles").hidden = limit === 1;
    el("spy-role-choices").innerHTML = Array.from({ length: limit }, (_, index) => {
      const count = index + 1;
      return choice("spy-count", count, count + " 位", count === spyCount);
    }).join("");
  }

  function closeSpyWord() {
    if (round?.phase !== "peek") return;
    round.phase = "deal";
    renderSpy();
  }

  function renderSpy() {
    stopSpeech();

    if (!round) {
      const people = Array.from({ length: 8 }, (_, index) => index + 3);
      spyStage.innerHTML =
        '<fieldset><legend>人数</legend><div class="choices">' +
        people.map(count => choice("spy-n", count, count + " 人", count === personCount)).join("") +
        '</div></fieldset><fieldset id="spy-roles"><legend>卧底人数</legend>' +
        '<div class="choices role-choices" id="spy-role-choices"></div></fieldset>' +
        '<div class="actions">' + button("start", "开始发牌") + '</div>';
      el("start").onclick = startSpy;
      spyStage.querySelector('fieldset').onchange = event => {
        personCount = Number(event.target.value);
        renderSpyOptions();
      };
      el("spy-role-choices").onchange = event => {
        spyCount = Number(event.target.value);
      };
      renderSpyOptions();
      return;
    }

    if (round.phase === "deal" || round.phase === "peek") {
      const peek = round.phase === "peek";
      const word = peek ? round.split[Number(round.spies.includes(round.current))] : "";
      const picture = pictureMarkup(word);
      const content = peek
        ? (picture ? '<span class="picture" aria-hidden="true">' + picture + '</span>' : "") +
          '<span class="word">' + word + '</span>'
        : "请把手机交给 " + round.current + " 号";
      spyStage.innerHTML =
        '<span class="round-label">' + round.current + " / " + round.n + ' 号玩家</span>' +
        '<div class="prompt-card' + (peek ? ' spy-flip' : '') + '" aria-live="off">' + content + '</div>' +
        '<div class="actions">' + (peek
          ? button("advance", "盖牌并继续") + button("spy-speak", "戴耳机听词", "secondary speech-button")
          : button("reveal", "只有我看词")) + '</div>';

      if (peek) {
        el("advance").onclick = () => {
          if (round.current === round.n) {
            round.phase = "discuss";
          } else {
            round.current++;
            round.phase = "deal";
          }
          renderSpy();
          el(round.phase === "deal" ? "reveal" : "vote").focus();
        };
        el("spy-speak").onclick = () => speak(word);
      } else {
        el("reveal").onclick = () => {
          round.phase = "peek";
          renderSpy();
          el("advance").focus();
        };
      }
    } else if (round.phase === "discuss") {
      const update = round.last ? round.last + " 号已出局，卧底还在。 " : "";
      spyStage.innerHTML =
        '<p class="info">' + update + '依次描述自己的词，讨论后投票。</p>' +
        '<div class="actions">' + button("vote", "进入投票") + '</div>';
      el("vote").onclick = () => {
        round.phase = "vote";
        renderSpy();
      };
    } else if (round.phase === "vote") {
      spyStage.innerHTML =
        '<fieldset><legend>投票选出要出局的人</legend><div class="choices vote-choices">' +
        round.alive.map(player => choice("suspect", player, player + " 号")).join("") +
        '</div></fieldset><div class="actions">' + button("eject", "确认出局") +
        button("tie", "平票重投", "secondary") + '</div><p class="info" id="vote-msg" role="status" hidden></p>';
      const selected = () => spyStage.querySelector('input[name="suspect"]:checked');
      const voteMessage = text => {
        el("vote-msg").textContent = text;
        el("vote-msg").hidden = false;
      };
      el("eject").onclick = () => {
        const voted = selected();
        if (!voted) {
          voteMessage("先选一位玩家。");
          return;
        }
        eliminate(round, Number(voted.value));
        renderSpy();
      };
      el("tie").onclick = () => {
        const voted = selected();
        if (voted) voted.checked = false;
        voteMessage("请重新讨论并投票。");
      };
    } else {
      const survivingSpy = round.alive.some(player => round.spies.includes(player));
      const winner = survivingSpy ? "卧底获胜" : "平民获胜";
      spyStage.innerHTML =
        '<div class="prompt-card word">' + winner + '</div><p class="info"><strong>' + round.spies.join("、") +
        ' 号是卧底</strong><br>平民词：' + round.split[0] + '<br>卧底词：' + round.split[1] +
        '</p><div class="actions">' + button("again", "再来一局") + button("settings", "设置", "secondary") + '</div>';
      el("again").onclick = startSpy;
      el("settings").onclick = () => {
        round = null;
        renderSpy();
      };
    }

    if (round.phase !== "result") {
      spyStage.insertAdjacentHTML("beforeend", button("quit", "结束本局", "quiet"));
      el("quit").onclick = () => {
        stopSpeech();
        closeSpyWord();
        quitDialog.returnValue = "";
        quitDialog.showModal();
      };
    }
  }

  quitDialog.addEventListener("close", () => {
    if (quitDialog.returnValue === "quit") {
      round = null;
      renderSpy();
      el("start").focus();
    } else {
      el("quit")?.focus();
    }
  });

  const sketchFace = el("sketch-face");
  const sketchWord = el("sketch-word");
  const sketchPicture = el("sketch-picture");
  const sketchSpeak = el("sketch-speak");
  const sketchToggle = el("sketch-toggle");
  const sketchStart = el("sketch-start");
  const sketchTimer = el("sketch-timer");
  const sketchClock = el("sketch-clock");
  const sketchFinished = el("sketch-finished");
  const sketchSolved = el("sketch-solved");
  const sketchNext = el("sketch-next");
  const sketchShuffle = el("sketch-shuffle");
  const sketchDuration = 60_000;
  const sketchStorageKey = "party-games.paper-deck";
  const sketchTerms = new Set(SKETCH_WORDS);
  let sketchDeck = loadSketchDeck();
  let sketchDeadline = 0;
  let sketchInterval;

  function loadSketchDeck() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(sketchStorageKey));
      if (Array.isArray(saved?.cards) && saved.cards.length === SKETCH_WORDS.length &&
          new Set(saved.cards).size === sketchTerms.size &&
          saved.cards.every(word => sketchTerms.has(word)) &&
          Number.isInteger(saved.index) && saved.index >= 0 && saved.index <= saved.cards.length) {
        return saved;
      }
    } catch {
      // Storage can be unavailable in some browsers. The current page can still play.
    }
    return { cards: shuffle(SKETCH_WORDS), index: 0 };
  }

  function storeSketchDeck() {
    try {
      sessionStorage.setItem(sketchStorageKey, JSON.stringify(sketchDeck));
    } catch {
      // Keep playing with the in-memory deck if the browser blocks storage.
    }
  }

  function hideSketchWord() {
    if (sketchFace.hidden) return;
    stopSpeech();
    sketchFace.hidden = true;
    sketchStart.hidden = true;
    sketchSpeak.hidden = true;
    sketchWord.textContent = "";
    setPicture(sketchPicture, "");
    sketchToggle.hidden = Boolean(sketchDeadline);
  }

  function finishSketch(solved) {
    clearInterval(sketchInterval);
    sketchDeadline = 0;
    sketchClock.hidden = solved;
    sketchFinished.textContent = solved ? "猜中了" : "时间到";
    sketchFinished.hidden = false;
    sketchSolved.hidden = true;
    sketchNext.hidden = false;
    sketchShuffle.hidden = false;
  }

  function updateSketchTimer() {
    const seconds = Math.max(0, Math.ceil((sketchDeadline - Date.now()) / 1000));
    const display = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
    if (sketchClock.textContent !== display) sketchClock.textContent = display;
    if (seconds === 0) finishSketch(false);
  }

  function prepareSketch() {
    clearInterval(sketchInterval);
    sketchDeadline = 0;
    hideSketchWord();
    const exhausted = sketchDeck.index === sketchDeck.cards.length;
    sketchTimer.hidden = !exhausted;
    sketchClock.hidden = exhausted;
    sketchFinished.hidden = !exhausted;
    sketchFinished.textContent = exhausted ? "这轮题目已用完" : "";
    sketchSolved.hidden = true;
    sketchNext.hidden = true;
    sketchShuffle.hidden = false;
    sketchShuffle.classList.toggle("primary", exhausted);
    sketchToggle.hidden = exhausted;
  }

  sketchToggle.onclick = () => {
    const word = sketchDeck.cards[sketchDeck.index];
    if (!word || sketchDeadline) return;
    sketchToggle.hidden = true;
    sketchFace.hidden = false;
    sketchStart.hidden = false;
    sketchSpeak.hidden = false;
    sketchWord.textContent = word;
    setPicture(sketchPicture, word);
    sketchStart.focus();
  };
  sketchSpeak.onclick = () => speak(sketchWord.textContent);
  sketchStart.onclick = () => {
    if (sketchFace.hidden || sketchDeadline) return;
    sketchDeadline = Date.now() + sketchDuration;
    hideSketchWord();
    updateSketchTimer();
    sketchTimer.hidden = false;
    sketchClock.hidden = false;
    sketchSolved.hidden = false;
    sketchShuffle.hidden = true;
    sketchTimer.focus();
    sketchInterval = setInterval(updateSketchTimer, 200);
  };
  sketchSolved.onclick = () => {
    if (!sketchDeadline) return;
    finishSketch(true);
    sketchNext.focus();
  };
  sketchNext.onclick = () => {
    if (sketchNext.hidden) return;
    sketchDeck.index++;
    storeSketchDeck();
    prepareSketch();
    (sketchToggle.hidden ? sketchShuffle : sketchToggle).focus();
  };
  sketchShuffle.onclick = () => {
    if (sketchDeadline) return;
    const shown = sketchDeck.cards[Math.min(sketchDeck.index, sketchDeck.cards.length - 1)];
    const shuffled = shuffle(SKETCH_WORDS);
    if (shuffled[0] === shown) [shuffled[0], shuffled[1]] = [shuffled[1], shuffled[0]];
    sketchDeck = { cards: shuffled, index: 0 };
    storeSketchDeck();
    prepareSketch();
    sketchToggle.focus();
  };

  const tabs = [...document.querySelectorAll('[role="tab"]')];
  let activeTab = 0;

  function selectTab(index) {
    if (index === activeTab) return;
    stopSpeech();
    if (activeTab === 1) closeSpyWord();
    if (activeTab === 2) hideSketchWord();
    activeTab = index;
    tabs.forEach((tab, position) => {
      const selected = position === index;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      el(tab.getAttribute("aria-controls")).hidden = !selected;
    });
    window.scrollTo(0, 0);
  }

  tabs.forEach((tab, index) => {
    tab.onclick = () => selectTab(index);
    tab.onkeydown = event => {
      let next;
      switch (event.key) {
        case "ArrowLeft": next = (index + tabs.length - 1) % tabs.length; break;
        case "ArrowRight": next = (index + 1) % tabs.length; break;
        case "Home": next = 0; break;
        case "End": next = tabs.length - 1; break;
        default: return;
      }
      event.preventDefault();
      selectTab(next);
      tabs[next].focus();
    };
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      if (sketchDeadline) updateSketchTimer();
      return;
    }
    stopSpeech();
    closeSpyWord();
    if (activeTab === 2) hideSketchWord();
  });

  nextGuess();
  renderSpy();
  storeSketchDeck();
  prepareSketch();
}
