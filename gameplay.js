const GRID_SIZE = 9;
const TOTAL_FRAGMENTS = GRID_SIZE * GRID_SIZE; // 81 square (90-degree) pieces
const MILESTONE_VALUES = [0, 20, 30, 50, 75, 150];

let activeSession = {
    gridSize: 9,
    submode: 'rebuild',
    photoDataUrl: null,
    coins: 250
};

let onReturnToMyPhotoCallback = null;

function createHomeIconSvg() {
    return `
        <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M11.3 2.3a1 1 0 0 1 1.4 0l8.6 7.8a1 1 0 0 1-.67 1.74H19v8.16a1.5 1.5 0 0 1-1.5 1.5h-3.25a.75.75 0 0 1-.75-.75v-4.5a1.5 1.5 0 0 0-3 0v4.5a.75.75 0 0 1-.75.75H6.5A1.5 1.5 0 0 1 5 20v-8.16H3.37a1 1 0 0 1-.67-1.74l8.6-7.8Z"/>
        </svg>
    `;
}

function buildMilestoneNodesHtml() {
    return MILESTONE_VALUES.map((val, idx) => {
        const isCompleted = idx === 0;
        return `
            <span class="gp-node ${isCompleted ? 'completed' : ''}">
                ${isCompleted ? `
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                        <polyline points="5 13 10 18 19 6"/>
                    </svg>
                ` : ''}
            </span>
        `;
    }).join('');
}

function buildMilestoneLabelsHtml() {
    return MILESTONE_VALUES.map((val) => `
        <span class="gp-milestone-label">
            <img src="./assets/coin.webp" alt="">
            <span>${val}</span>
        </span>
    `).join('');
}

function buildBoardCellsHtml() {
    let html = '';
    for (let i = 0; i < TOTAL_FRAGMENTS; i++) {
        html += `<div class="gp-board-cell" data-cell="${i}"></div>`;
    }
    return html;
}

function renderGameplayLayout(container) {
    container.innerHTML = `
        <div class="my-photo-top-bar">
            <div class="currency-bar" style="position: static;" aria-label="Currencies">
                <div class="currency-pill">
                    <img src="./assets/coin.webp" alt="Coins" class="currency-icon">
                    <span class="currency-value" id="gpCoinValue">${activeSession.coins.toLocaleString()}</span>
                    <button type="button" class="currency-plus-btn" id="gpCoinPlusBtn" aria-label="Add Coins">+</button>
                </div>
            </div>

            <button type="button" class="circle-icon-btn" id="gpHomeBtn" aria-label="Back to My Photo">
                ${createHomeIconSvg()}
            </button>
        </div>

        <div class="gp-milestone-strip">
            <div class="gp-track-box">
                <div class="gp-track-nodes-row">
                    <div class="gp-track-line-bg"></div>
                    <div class="gp-track-line-active"></div>
                    ${buildMilestoneNodesHtml()}
                </div>
                <div class="gp-track-labels-row">
                    ${buildMilestoneLabelsHtml()}
                </div>
            </div>

            <div class="gp-wallet-box" aria-label="Wallet">
                <img src="./assets/wallet.webp" alt="Wallet" class="gp-wallet-img">
                <span class="gp-wallet-val" id="gpWalletValue">0</span>
            </div>
        </div>

        <div class="gp-board-frame" id="gpBoardFrame" aria-label="9x9 Puzzle Board">
            ${buildBoardCellsHtml()}
        </div>

        <div class="gp-tray-card" id="gpTrayCard">
            <div class="gp-tray-main-row">
                <button type="button" class="gp-tray-arrow-btn" id="gpTrayPrevBtn" aria-label="Previous Pieces">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                        <polyline points="15 6 9 12 15 18"/>
                    </svg>
                </button>

                <div class="gp-tray-pieces-scroll" id="gpTrayPiecesContainer"></div>

                <button type="button" class="gp-tray-shuffle-icon" id="gpTrayShuffleBtn" aria-label="Shuffle Pieces">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                        <polyline points="16 3 21 3 21 8"/>
                        <line x1="4" y1="20" x2="21" y2="3"/>
                        <polyline points="21 16 21 21 16 21"/>
                        <line x1="15" y1="15" x2="21" y2="21"/>
                        <line x1="4" y1="4" x2="9" y2="9"/>
                    </svg>
                </button>

                <button type="button" class="gp-tray-arrow-btn" id="gpTrayNextBtn" aria-label="Next Pieces">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                        <polyline points="9 6 15 12 9 18"/>
                    </svg>
                </button>
            </div>

            <div class="gp-tray-scrollbar-track" aria-hidden="true">
                <div class="gp-tray-scrollbar-thumb" id="gpTrayScrollThumb"></div>
            </div>
        </div>

        <div class="gp-bottom-actions">
            <button type="button" class="gp-action-pill" id="gpHintBtn" aria-label="Hint 100 Coins">
                <span class="gp-hint-bulb" aria-hidden="true">💡</span>
                <span class="gp-hint-label">Hint</span>
                <span class="gp-hint-divider" aria-hidden="true"></span>
                <img src="./assets/coin.webp" alt="" class="gp-hint-coin">
                <span class="gp-hint-cost">100</span>
            </button>

            <button type="button" class="gp-action-pill" id="gpRevealBtn" aria-label="Reveal Free">
                <svg class="gp-reveal-eye" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 5c-5.2 0-9.2 3.3-10.8 7 1.6 3.7 5.6 7 10.8 7s9.2-3.3 10.8-7c-1.6-3.7-5.6-7-10.8-7Zm0 11.5a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9Zm0-2.1a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8Z"/>
                </svg>
                <span class="gp-reveal-text-group">
                    <span class="gp-reveal-title">Reveal</span>
                    <span class="gp-reveal-free">FREE</span>
                </span>
            </button>
        </div>
    `;

    const homeBtn = document.getElementById('gpHomeBtn');
    if (homeBtn) {
        homeBtn.addEventListener('click', () => {
            closeGameplayToMyPhoto();
        });
    }
}

function populateSquareFragmentsIntoTray(photoDataUrl) {
    const trayContainer = document.getElementById('gpTrayPiecesContainer');
    if (!trayContainer) return;

    trayContainer.innerHTML = '';

    const img = new Image();
    img.onload = function () {
        const pieceSizePx = 46; // Square 1:1 (90-degree corner) piece inside the tray
        const sourceSide = Math.min(img.naturalWidth, img.naturalHeight);
        const offsetX = (img.naturalWidth - sourceSide) / 2;
        const offsetY = (img.naturalHeight - sourceSide) / 2;
        const cellSourceSize = sourceSide / GRID_SIZE;

        // Pre-crop each of the 81 square fragments onto an offscreen square canvas
        const cropCanvas = document.createElement('canvas');
        cropCanvas.width = pieceSizePx;
        cropCanvas.height = pieceSizePx;
        const ctx = cropCanvas.getContext('2d');

        for (let row = 0; row < GRID_SIZE; row++) {
            for (let col = 0; col < GRID_SIZE; col++) {
                const index = row * GRID_SIZE + col;
                ctx.clearRect(0, 0, pieceSizePx, pieceSizePx);
                ctx.drawImage(
                    img,
                    offsetX + col * cellSourceSize,
                    offsetY + row * cellSourceSize,
                    cellSourceSize,
                    cellSourceSize,
                    0,
                    0,
                    pieceSizePx,
                    pieceSizePx
                );

                const pieceEl = document.createElement('div');
                pieceEl.className = 'gp-piece-fragment';
                pieceEl.dataset.fragmentIndex = String(index);
                pieceEl.dataset.row = String(row);
                pieceEl.dataset.col = String(col);
                pieceEl.style.backgroundImage = `url("${cropCanvas.toDataURL('image/png')}")`;
                pieceEl.style.backgroundSize = '100% 100%';
                trayContainer.appendChild(pieceEl);
            }
        }
    };
    img.src = photoDataUrl;
}

export function setGameplayReturnHandler(handler) {
    onReturnToMyPhotoCallback = handler;
}

export function syncAndOpenGameplay(sessionData) {
    activeSession = {
        gridSize: sessionData.gridSize,
        submode: sessionData.submode,
        photoDataUrl: sessionData.photoDataUrl,
        coins: typeof sessionData.coins === 'number' ? sessionData.coins : activeSession.coins
    };

    const gameplayContainer = document.getElementById('activeGameplayUi');
    const myPhotoUi = document.getElementById('myPhotoUi');
    const gameplayBg = document.getElementById('screenGameplayBg');

    if (!gameplayContainer) return;

    renderGameplayLayout(gameplayContainer);

    if (activeSession.gridSize === 9 && activeSession.submode === 'rebuild' && activeSession.photoDataUrl) {
        populateSquareFragmentsIntoTray(activeSession.photoDataUrl);
    }

    if (myPhotoUi) {
        myPhotoUi.classList.remove('active');
    }
    if (gameplayBg) {
        gameplayBg.classList.add('active');
    }
    gameplayContainer.classList.add('active');
}

export function closeGameplayToMyPhoto() {
    const gameplayContainer = document.getElementById('activeGameplayUi');
    const myPhotoUi = document.getElementById('myPhotoUi');
    const gameplayBg = document.getElementById('screenGameplayBg');

    if (gameplayContainer) {
        gameplayContainer.classList.remove('active');
    }
    if (gameplayBg) {
        gameplayBg.classList.add('active');
    }
    if (myPhotoUi) {
        myPhotoUi.classList.add('active');
    }

    if (typeof onReturnToMyPhotoCallback === 'function') {
        onReturnToMyPhotoCallback();
    }
}
