const GRID_SIZE = 9;

let activeSession = {
    gridSize: 9,
    submode: 'rebuild',
    photoDataUrl: null,
    coins: 250
};

let onReturnToMyPhotoCallback = null;
let gameplayEventsBound = false;

function updateGameplayCoinDisplay() {
    const coinEl = document.getElementById('gpCoinValue');
    if (coinEl) {
        coinEl.textContent = activeSession.coins.toLocaleString();
    }
}

function clearBoardFragments() {
    const boardFrame = document.getElementById('gpBoardFrame');
    if (!boardFrame) return;
    boardFrame.querySelectorAll('.gp-board-cell').forEach((cell) => {
        cell.replaceChildren();
    });
}

function buildDerangedIndices(totalCount) {
    const indices = Array.from({ length: totalCount }, (_, i) => i);
    if (totalCount <= 1) return indices;

    // Fisher-Yates shuffle
    for (let i = indices.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const temp = indices[i];
        indices[i] = indices[j];
        indices[j] = temp;
    }

    // Ensure no fragment sits in its own original tile index
    for (let i = 0; i < indices.length; i++) {
        if (indices[i] === i) {
            const swapWith = (i + 1) % indices.length;
            const temp = indices[i];
            indices[i] = indices[swapWith];
            indices[swapWith] = temp;
        }
    }

    return indices;
}

function populateRearrangedFragmentsIntoBoard(photoDataUrl) {
    const boardFrame = document.getElementById('gpBoardFrame');
    if (!boardFrame) return;

    clearBoardFragments();

    const img = new Image();
    img.onload = function () {
        const pieceSizePx = 64;
        const sourceSide = Math.min(img.naturalWidth, img.naturalHeight);
        const offsetX = (img.naturalWidth - sourceSide) / 2;
        const offsetY = (img.naturalHeight - sourceSide) / 2;
        const cellSourceSize = sourceSide / GRID_SIZE;

        const cropCanvas = document.createElement('canvas');
        cropCanvas.width = pieceSizePx;
        cropCanvas.height = pieceSizePx;
        const ctx = cropCanvas.getContext('2d');

        const fragments = [];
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

                fragments.push({
                    index,
                    row,
                    col,
                    dataUrl: cropCanvas.toDataURL('image/png')
                });
            }
        }

        const derangedOrder = buildDerangedIndices(fragments.length);
        const cells = boardFrame.querySelectorAll('.gp-board-cell');

        cells.forEach((cell, tileIndex) => {
            const frag = fragments[derangedOrder[tileIndex]];
            const tileEl = document.createElement('div');
            tileEl.className = 'gp-board-tile-piece';
            tileEl.dataset.fragmentIndex = String(frag.index);
            tileEl.dataset.originRow = String(frag.row);
            tileEl.dataset.originCol = String(frag.col);
            tileEl.dataset.tileIndex = String(tileIndex);
            tileEl.style.backgroundImage = `url("${frag.dataUrl}")`;
            cell.appendChild(tileEl);
        });
    };
    img.src = photoDataUrl;
}

function populateSquareFragmentsIntoTray(photoDataUrl) {
    const trayContainer = document.getElementById('gpTrayPiecesContainer');
    if (!trayContainer) return;

    trayContainer.replaceChildren();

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

function bindGameplayEvents() {
    if (gameplayEventsBound) return;
    gameplayEventsBound = true;

    const homeBtn = document.getElementById('gpHomeBtn');
    if (homeBtn) {
        homeBtn.addEventListener('click', () => {
            closeGameplayToMyPhoto();
        });
    }

    const shuffleBtn = document.getElementById('gpArrangeShuffleBtn');
    if (shuffleBtn) {
        shuffleBtn.addEventListener('click', () => {
            if (
                activeSession.gridSize === 9 &&
                activeSession.submode === 'arrange' &&
                activeSession.photoDataUrl
            ) {
                populateRearrangedFragmentsIntoBoard(activeSession.photoDataUrl);
            }
        });
    }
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

    bindGameplayEvents();
    updateGameplayCoinDisplay();

    const isArrange9x9 = activeSession.gridSize === 9 && activeSession.submode === 'arrange';
    gameplayContainer.classList.toggle('mode-arrange', isArrange9x9);

    if (activeSession.gridSize === 9 && activeSession.submode === 'rebuild' && activeSession.photoDataUrl) {
        clearBoardFragments();
        populateSquareFragmentsIntoTray(activeSession.photoDataUrl);
    } else if (isArrange9x9 && activeSession.photoDataUrl) {
        populateRearrangedFragmentsIntoBoard(activeSession.photoDataUrl);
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
        gameplayContainer.classList.remove('mode-arrange');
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
