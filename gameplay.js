function slicePhotoIntoFragments(photoDataUrl, gridSize) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
            const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
            const sxStart = ((img.naturalWidth || img.width) - side) / 2;
            const syStart = ((img.naturalHeight || img.height) - side) / 2;
            const srcStep = side / gridSize;
            const outSize = 160;

            const fragments = [];
            for (let row = 0; row < gridSize; row++) {
                for (let col = 0; col < gridSize; col++) {
                    const canvas = document.createElement('canvas');
                    canvas.width = outSize;
                    canvas.height = outSize;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(
                        img,
                        sxStart + col * srcStep,
                        syStart + row * srcStep,
                        srcStep,
                        srcStep,
                        0,
                        0,
                        outSize,
                        outSize
                    );
                    fragments.push(canvas.toDataURL('image/png'));
                }
            }
            resolve(fragments);
        };
        img.onerror = reject;
        img.src = photoDataUrl;
    });
}

function shuffleArray(items) {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

export async function setupPhotoPuzzle({ gridSize, submode, photoDataUrl }) {
    const boardEl = document.getElementById('gameplayBoardGrid');
    const trayEl = document.getElementById('gameplayBottomTray');
    if (!boardEl || !trayEl) return;

    boardEl.className = `gameplay-board-frame grid-${gridSize}`;
    boardEl.innerHTML = '';
    trayEl.innerHTML = '';

    const totalCells = gridSize * gridSize;
    for (let i = 0; i < totalCells; i++) {
        const cell = document.createElement('div');
        cell.className = 'gameplay-grid-cell';
        boardEl.appendChild(cell);
    }

    const fragments = await slicePhotoIntoFragments(photoDataUrl, gridSize);

    if (submode === 'arrange') {
        const shuffled = shuffleArray(fragments);
        const cells = boardEl.querySelectorAll('.gameplay-grid-cell');
        shuffled.forEach((dataUrl, idx) => {
            const piece = document.createElement('img');
            piece.src = dataUrl;
            piece.className = 'gameplay-piece-img';
            piece.alt = `Piece ${idx + 1}`;
            cells[idx].appendChild(piece);
        });
    } else if (submode === 'rebuild') {
        const shuffled = shuffleArray(fragments);
        shuffled.forEach((dataUrl, idx) => {
            const slot = document.createElement('div');
            slot.className = 'gameplay-tray-piece';
            const piece = document.createElement('img');
            piece.src = dataUrl;
            piece.className = 'gameplay-piece-img';
            piece.alt = `Piece ${idx + 1}`;
            slot.appendChild(piece);
            trayEl.appendChild(slot);
        });
    }
}
