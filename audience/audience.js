"use strict";

const ID_KEY = "scoreForAllOfUs.phoneId";   // where this phone's ID is saved
let socket = null;
let autoReconnect = true;                   // false after "locked" or "reset": wait for YES

// Show only one screen, hide all the others
const SCREENS = ["joinScreen", "declinedScreen", "waitScreen",
                 "voteScreen", "listenScreen", "lockedScreen", "finalScreen"];
let currentScreen = "joinScreen";
function showScreen(id) {
    currentScreen = id;
    for (const screen of SCREENS) {
        document.getElementById(screen).hidden = (screen !== id);
    }
}

let countdownTimer = null;

function startCountdown(seconds) {
    clearInterval(countdownTimer); // stop any earlier countdown
    let remaining = Math.ceil(seconds);
    const display = document.getElementById("countdown");
    display.textContent = remaining;
    countdownTimer = setInterval(() => {
        remaining -= 1;
        display.textContent = Math.max(remaining, 0);
        if (remaining <= 0) {
            clearInterval(countdownTimer);
        }
    }, 1000);
}

// This phone's ID: made once, remembered across reloads
function getPhoneId() {
    let id = localStorage.getItem(ID_KEY);
    if (!id) {
        id = crypto.randomUUID();
        localStorage.setItem(ID_KEY, id);
    }
    return id;
}

// What to do with each message from the server
function handleMessage(event) {
    const message = JSON.parse(event.data);
    if (message.type === "locked") {
        autoReconnect = false;
        localStorage.removeItem(ID_KEY);       // never really joined: forget the ID
        showScreen("lockedScreen");

    } else if (message.type === "vote_open") {
        document.getElementById("voteText").textContent = message.text;
        for (const button of document.querySelectorAll(".color")) {
            button.classList.remove("chosen"); // clear last page's choice
        }
        startCountdown(message.seconds);
        showScreen("voteScreen");

    } else if (message.type === "vote_closed") {
        clearInterval(countdownTimer);
        showScreen("listenScreen");

    } else if (message.type === "reset") {
        clearInterval(countdownTimer);
        autoReconnect = false;
        localStorage.removeItem(ID_KEY);       // the room starts over: press YES again
        socket.close();
        showScreen("joinScreen");

    } else if (message.type === "final") {
        clearInterval(countdownTimer);
        document.getElementById("finalText").textContent = message.text;
        showScreen("finalScreen");
    }
}

// Open (or reopen) the connection to the server
function connect() {
    if (socket && socket.readyState <= WebSocket.OPEN) {
        return;                                // already connecting or connected
    }
    socket = new WebSocket(SERVER_URL);
    socket.addEventListener("open", () => {
        socket.send(JSON.stringify({ type: "hello", role: "audience", id: getPhoneId() }));
        if (currentScreen === "joinScreen") {
            showScreen("waitScreen");
        }
    });
    socket.addEventListener("message", handleMessage);
    socket.addEventListener("close", () => {
        if (autoReconnect) {
            setTimeout(connect, 2000);         // try again in 2 seconds
        }
    });
}

// YES - join the room
document.getElementById("yes").addEventListener("click", () => {
    autoReconnect = true;
    connect();
});

// NO - never connect to the room
document.getElementById("no").addEventListener("click", () => {
    showScreen("declinedScreen");
});

// Color buttons - send this phone's vote (pressing again overrides it)
for (const button of document.querySelectorAll(".color")) {
    button.addEventListener("click", () => {
        socket.send(JSON.stringify({ type: "vote", color: button.dataset.color }));
        for (const other of document.querySelectorAll(".color")) {
            other.classList.remove("chosen");
        }
        button.classList.add("chosen");
    });
}

// A phone that already joined (reload, or back to this tab) rejoins by itself
if (localStorage.getItem(ID_KEY)) {
    connect();
}
document.addEventListener("visibilitychange", () => {
    if (!document.hidden && autoReconnect && localStorage.getItem(ID_KEY)) {
        connect();
    }
});
