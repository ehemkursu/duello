const firebaseConfig = {
    apiKey: "AIzaSyDwZu5gk_qH9uX2tJR37hxiKaPE5trdVP8",
    authDomain: "duello-e11c2.firebaseapp.com",
    databaseURL: "https://duello-e11c2-default-rtdb.europe-west1.firebasedatabase.app",
    projectId: "duello-e11c2",
    storageBucket: "duello-e11c2.firebasestorage.app",
    messagingSenderId: "53740620285",
    appId: "1:53740620285:web:c2c61cc83edd1b7378b194"
};

if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);
const db = firebase.database();

let currentRoom = "", playerId = "", isAdmin = false, isBot = false, localText = "";
let gameData = { correct: 0, wrong: 0, words: [], index: 0, duration: 60, wrongWords: [] };
let isRacingStarted = false;
let botInterval = null;

// KÜTÜPHANEYİ DİNLE
function listenLibrary() {
    db.ref('library').on('value', (snap) => {
        const listArea = document.getElementById('library-list');
        const data = snap.val();
        if (!data) {
            listArea.innerHTML = "<p style='font-size:0.8rem; opacity:0.5;'>Kütüphane şu an boş.</p>";
            return;
        }
        listArea.innerHTML = "";
        Object.keys(data).forEach(key => {
            const btn = document.createElement('div');
            btn.className = 'room-item'; // CSS'teki siber buton stilini kullanır
            btn.style.fontSize = "0.85rem";
            btn.style.padding = "10px";
            btn.style.marginBottom = "5px";
            btn.innerHTML = `📄 ${key}`;
            btn.onclick = () => {
                localText = data[key];
                document.getElementById('file-status').innerText = "✅ " + key;
                alert(`"${key}" metni başarıyla seçildi.`);
            };
            listArea.appendChild(btn);
        });
    });
}
listenLibrary();

// DOSYA YÜKLEME
document.getElementById('text-upload').addEventListener('change', function(e) {
    const reader = new FileReader();
    reader.onload = function(ev) {
        localText = ev.target.result.trim().replace(/\s+/g, ' ');
        document.getElementById('file-status').innerText = "✅ Yerel Dosya";
    };
    reader.readAsText(this.files[0]);
});

window.createRoom = function() {
    const name = document.getElementById('player-name').value.trim();
    const code = document.getElementById('room-code').value.trim().toUpperCase();
    if (!name || !code) return alert("Bilgileri doldurun!");
    db.ref('rooms/' + code).once('value', (snap) => {
        if (snap.exists()) return alert("Oda zaten var!");
        isAdmin = true; playerId = name + "_" + Math.floor(Math.random() * 1000);
        currentRoom = code;
        db.ref('rooms/' + code).set({ status: 'waiting', text: "", admin: playerId });
        db.ref('rooms/' + code + '/players/' + playerId).set({ name: name, correct: 0, wrong: 0 });
        listenRoom(code);
        alert("✅ ODA KURULDU: " + code);
    });
};

window.joinRoom = function() {
    const name = document.getElementById('player-name').value.trim();
    const code = document.getElementById('room-code').value.trim().toUpperCase();
    if (!name || !code) return alert("Bilgileri doldurun!");
    db.ref('rooms/' + code).once('value', (snap) => {
        if (!snap.exists()) return alert("Oda bulunamadı!");
        if (snap.val().status !== 'waiting') return alert("Yarış başladı!");
        isAdmin = false; playerId = name + "_" + Math.floor(Math.random() * 1000);
        currentRoom = code;
        db.ref('rooms/' + code + '/players/' + playerId).set({ name: name, correct: 0, wrong: 0 });
        listenRoom(code);
        alert("🔗 BAĞLANTI BAŞARILI!");
    });
};

window.startBotMode = function() {
    if(!localText) return alert("Lütfen bir metin seçin veya yükleyin!");
    isBot = true; isAdmin = true;
    alert("🤖 BOT MODU HAZIR!");
};

window.startRace = function() {
    if(!isAdmin) return alert("Sadece yönetici başlatabilir!");
    if(!localText) return alert("Metin seçilmedi!");
    const dur = parseInt(document.getElementById('duration').value);
    const bs = document.getElementById('allow-backspace').checked;
    const grammar = document.getElementById('use-grammar').checked;
    let text = localText;
    if (!grammar) text = text.toLocaleLowerCase('tr-TR').replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g,"");

    if (isBot) {
        startCountdown(() => {
            isRacingStarted = true;
            runGame({ text: text, config: { duration: dur, backspace: true } });
        });
    } else {
        db.ref('rooms/' + currentRoom).update({ status: 'counting', text: text, config: { duration: dur, backspace: bs } });
    }
};

function startCountdown(callback) {
    let count = 3;
    const display = document.getElementById('text-display');
    const interval = setInterval(() => {
        display.innerHTML = `<div style="font-size:100px; text-align:center; color:var(--primary);">${count}</div>`;
        if (count-- <= 0) { clearInterval(interval); callback(); }
    }, 1000);
}

function listenRoom(code) {
    db.ref('rooms/' + code).on('value', (snap) => {
        const data = snap.val(); if (!data) return;
        document.getElementById('lobby-players').innerText = Object.values(data.players || {}).map(p => p.name).join(", ");
        if (data.status === 'counting' && !isRacingStarted) {
            isRacingStarted = true;
            startCountdown(() => runGame(data));
        }
        if (data.status === 'finished') showResults(data.players);
    });
}

function runGame(data) {
    const input = document.getElementById('typing-input');
    input.disabled = false; input.focus();
    input.onkeydown = (e) => {
        if (!data.config.backspace && e.key === "Backspace") e.preventDefault();
        if (e.ctrlKey && ['c','v','x','a'].includes(e.key.toLowerCase())) e.preventDefault();
    };
    gameData.words = data.text.split(" ");
    gameData.duration = data.config.duration;
    gameData.index = 0; gameData.correct = 0; gameData.wrong = 0; gameData.wrongWords = [];
    let timeLeft = gameData.duration;
    const timer = setInterval(() => {
        timeLeft--;
        document.getElementById('timer').innerText = `00:${timeLeft.toString().padStart(2,'0')}`;
        if (timeLeft <= 0) {
            clearInterval(timer);
            input.disabled = true; isRacingStarted = false;
            document.getElementById('text-display').innerHTML = `<div style="font-size:50px; text-align:center; color:#ff4757;">SÜRE BİTTİ!</div>`;
            setTimeout(() => {
                if (isBot) finishBot(); 
                else if (isAdmin) {
                    db.ref('rooms/' + currentRoom).once('value', (s) => {
                        archiveResults(currentRoom, s.val().players);
                        db.ref('rooms/' + currentRoom).update({ status: 'finished' });
                    });
                }
            }, 2000);
        }
    }, 1000);
    renderText();
}

function renderText() {
    document.getElementById('text-display').innerHTML = gameData.words.map((w, i) => {
        let cls = i < gameData.index ? "correct" : (i === gameData.index ? "current" : "");
        return `<span class="${cls}">${w}</span> `;
    }).join("");
    const cur = document.querySelector('.current');
    if(cur) cur.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

document.getElementById('typing-input').addEventListener('input', function(e) {
    if (e.target.value.endsWith(" ")) {
        const typed = e.target.value.trim();
        const target = gameData.words[gameData.index];
        if (typed === target) gameData.correct++; else { gameData.wrong++; gameData.wrongWords.push(target); }
        gameData.index++; e.target.value = ""; renderText();
        if(!isBot) {
            db.ref(`rooms/${currentRoom}/players/${playerId}`).update({ 
                correct: gameData.correct, wrong: gameData.wrong, wrongWords: gameData.wrongWords 
            });
        }
    }
});

function archiveResults(code, players) {
    db.ref('archives/' + code + '/' + Date.now()).set({
        date: new Date().toLocaleString('tr-TR'),
        duration: gameData.duration + " Sn",
        results: players
    });
}

function finishBot() {
    const res = {}; const d = gameData.duration + " Sn";
    res[playerId] = { name: "Siz", correct: gameData.correct, wrong: gameData.wrong, duration: d, wrongWords: gameData.wrongWords };
    res["bot"] = { name: "🤖 Bot", correct: 40, wrong: 0, duration: d };
    showResults(res);
}

function showResults(players) {
    document.getElementById('results-screen').classList.remove('hidden');
    const sorted = Object.values(players).sort((a,b) => b.correct - a.correct);
    document.getElementById('results-body').innerHTML = sorted.map((p, i) => `
        <tr><td>#${i+1}</td><td>${p.name}</td><td>${p.duration || (gameData.duration + " Sn")}</td><td>${p.correct}</td><td>${p.wrong}</td></tr>
    `).join("");
}