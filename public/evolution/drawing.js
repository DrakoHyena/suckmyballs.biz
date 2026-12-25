const canvas = document.getElementById("canvas")
const ctx = canvas.getContext("2d")

function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}
window.addEventListener("resize", resizeCanvas());
resizeCanvas()

function renderBackground() {
    ctx.fillStyle = "black"
    ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function renderEntity(entity) {
    ctx.fillStyle = `rgb(${256 - entity.team}, ${256 - entity.team}, ${entity.team})`
    ctx.beginPath();
    ctx.arc(entity.x, entity.y, entity.size, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = "rgba(128, 0, 0, 0.5)";
    ctx.beginPath();
    ctx.arc(entity.x, entity.y, Math.max(1, entity.size * (entity.health / entity.maxHealth)), 0, 2 * Math.PI);
    ctx.fill();
}

function renderGame(entities) {
    renderBackground();
    for (let entity of entities) {
        renderEntity(entity)
    }
}

export { renderGame }
