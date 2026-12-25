import { renderGame } from "/evolution/drawing.js"
import { entities, Entity } from "/evolution/entity.js"

let playerEntity = new Entity(Math.random() * window.innerWidth, Math.random() * window.innerHeight, 50, 30)
entities.push(playerEntity)

const playerInputs = {
    up: false,
    down: false,
    left: false,
    right: false,
    targX: 0,
    targY: 0,
    firing: false,
}
window.addEventListener("mousemove", (e) => {
    playerInputs.targX = e.clientX
    playerInputs.targY = e.clientY
})
window.addEventListener("mouseup", (e) => {
    if (e.button === 0) playerInputs.firing = false;
})
window.addEventListener("mousedown", (e) => {
    if (e.button === 0) playerInputs.firing = true;
})
window.addEventListener("keydown", (e) => {
    if (e.key === "w") {
        playerInputs.up = true;
    }
    if (e.key === "s") {
        playerInputs.down = true
    }
    if (e.key === "a") {
        playerInputs.left = true
    }
    if (e.key === "d") {
        playerInputs.right = true;
    }
})
window.addEventListener("keyup", (e) => {
    if (e.key === "w") {
        playerInputs.up = false;
    }
    if (e.key === "s") {
        playerInputs.down = false
    }
    if (e.key === "a") {
        playerInputs.left = false
    }
    if (e.key === "d") {
        playerInputs.right = false;
    }
})

window.paused = false
function gameLoop() {
    if (window.paused) return;
    const s = performance.now();

    if (playerInputs.up) {
        playerEntity.vy -= playerEntity.speed
    }
    if (playerInputs.down) {
        playerEntity.vy += playerEntity.speed
    }
    if (playerInputs.left) {
        playerEntity.vx -= playerEntity.speed
    }
    if (playerInputs.right) {
        playerEntity.vx += playerEntity.speed
    }
    if (playerInputs.firing) {
        playerEntity.fire()
    }

    const scale = Math.max(window.innerWidth, window.innerHeight)
    playerEntity.targX = (playerInputs.targX - playerEntity.x) / scale;
    playerEntity.targY = (playerInputs.targY - playerEntity.y) / scale;

    for (let i = 0; i < entities.length; i++) {
        const entity = entities[i]
        entity.lifetime++;
        entity.friction()
        entity.bounds()
        entity.collide()
        if (entity.tick) entity.tick()
        if (entity.health < 0 || entity.range < entity.lifetime) {
            if (entity.onDead) entity.onDead();
            if (entity.health < 0 || entity.range < entity.lifetime) {
                entities.splice(i, 1)
                i--
            }
        } else if (entity.health < entity.maxHealth) {
            entity.health += 0.1;
        } else {
            entity.health = entity.maxHealth
        }
    }

    //console.log(`Gameloop completed in ${(performance.now() - s) / (1000 / 30)}% tick`)
}

setInterval(gameLoop, 1000 / 30)

function draw() {
    requestAnimationFrame(draw)
    renderGame(entities)
}
draw()

export { playerInputs, playerEntity }
