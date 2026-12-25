import { playerInputs, playerEntity } from "/evolution/main.js"
import { MicroAIU16Schema, MicroAIU16Renderer, MicroAIU16Player } from "/evolution/microai.js"
import { entities, Entity } from "/evolution/entity.js"

const playerWinsEle = document.getElementById("playerWins");
const aiWinsEle = document.getElementById("aiWins");
const exportModelEle = document.getElementById("exportModel");
const importModelEle = document.getElementById("importModel");
const pauseTrainingEle = document.getElementById("pauseTraining");
let pauseTraining = true;

let playerWins = 0;
let aiWins = 0;


class EvoModel extends Entity {
    constructor(x, y, health, size) {
        super(x, y, health, size);
    }

    tick() {
        const inputKey = [];
        let unit = 1 / Math.max(window.innerWidth, window.innerHeight)
        let xDist = this.x - playerEntity.x
        let yDist = this.y - playerEntity.y
        let nx = xDist * unit
        let ny = yDist * unit
        const r = Math.hypot(nx, ny)
        if (r > 0) {
            const scale = Math.sqrt(r) / r
            nx *= scale
            ny *= scale
        }
        let writeXDist = Math.round((nx * -.5 * 31) + 15.5)
        let writeYDist = Math.round((ny * -.5 * 31) + 15.5)
        let healthRatio = Math.round((this.health / this.maxHealth) * 7);
        let enemyRatio = Math.round((playerEntity.health / playerEntity.maxHealth) * 7);
        inputKey.push(writeXDist, writeYDist, healthRatio, enemyRatio);

        if (evoPlayer.scalar === 0) return; // no model loaded
        const [up, down, left, right, firing, targX, targY] = evoPlayer.run(inputKey)

        this.targX = (targX - 15.5) / 15.5
        this.targY = (targY - 15.5) / 15.5
        if (up) {
            this.vy -= this.speed
        }
        if (down) {
            this.vy += this.speed
        }
        if (left) {
            this.vx -= this.speed
        }
        if (right) {
            this.vx += this.speed
        }
        if (firing) {
            this.fire()
        }

    }
}


for (let i = 0; i < 2; i++) {
    let enemy = new EvoModel(window.innerWidth * .5, window.innerHeight * .5, playerEntity.maxHealth, playerEntity.size)
    enemy.speed *= 1
    entities.push(enemy)
    enemy.onDead = () => {
        enemy.health = enemy.maxHealth;
        enemy.x = Math.random() * window.innerWidth;
        enemy.y = Math.random() * window.innerHeight;
        enemy.team = 0
        playerEntity.health = playerEntity.maxHealth;
        evoPlayer.loadModel(evoRenderer.renderModel(true))
        playerWins++;
        playerWinsEle.innerHTML = playerWins;
    }


}
const evoInputSchema = new MicroAIU16Schema([5, 5, 3, 3]) // xDist | yDist | health ratio | enemy health ratio
const evoOutputSchema = new MicroAIU16Schema([1, 1, 1, 1, 1, 5, 5, 1]) // up | down | left | right | firing | targX | targY | padding
const evoRenderer = new MicroAIU16Renderer(evoInputSchema, evoOutputSchema)
const evoPlayer = new MicroAIU16Player(evoInputSchema, evoOutputSchema)

setInterval(() => {
    if (pauseTraining) return;
    const inputKey = [];
    const outputKey = [];
    const { up, down, left, right, firing, targX, targY } = playerInputs;

    let unit = 1 / Math.max(window.innerWidth, window.innerHeight)

    let xDist = playerEntity.x - enemy.x
    let yDist = playerEntity.y - enemy.y
    let nx = xDist * unit
    let ny = yDist * unit
    const r = Math.hypot(nx, ny)
    if (r > 0) {
        const scale = Math.sqrt(r) / r
        nx *= scale
        ny *= scale
    }
    let writeXDist = Math.round((nx * -.5 * 31) + 15.5)
    let writeYDist = Math.round((ny * -.5 * 31) + 15.5)
    let healthRatio = Math.round((playerEntity.health / playerEntity.maxHealth) * 7);
    let enemyRatio = Math.round((enemy.health / enemy.maxHealth) * 7);
    let writeXTarg = Math.round(playerEntity.targX * 15.5 + 15.5);
    let writeYTarg = Math.round(playerEntity.targY * 15.5 + 15.5);
    inputKey.push(writeXDist, writeYDist, healthRatio, enemyRatio);
    outputKey.push(up ? 1 : 0, down ? 1 : 0, left ? 1 : 0, right ? 1 : 0, firing ? 1 : 0, writeXTarg, writeYTarg, 0)
    evoRenderer.write(inputKey, outputKey, true);
}, 1000 / 30);

playerEntity.onDead = () => {
    playerEntity.health = playerEntity.maxHealth;
    playerEntity.x = Math.random() * window.innerWidth;
    playerEntity.y = Math.random() * window.innerHeight;
    enemy.health = enemy.maxHealth;
    aiWins++;
    aiWinsEle.innerHTML = aiWins;
}

exportModelEle.onclick = async () => {
    await navigator.clipboard.writeText(evoRenderer.renderModel(true))
    alert("Model exported");
}

importModelEle.onclick = async () => {
    const str = window.prompt("Paste model string below");
    if (str === "") {
        alert("Import failed; empty model")
        return;
    };
    evoPlayer.loadModel(str);
    alert("Model imported")
}

pauseTrainingEle.onclick = async () => {
    pauseTraining = !pauseTraining;
    pauseTrainingEle.innerHTML = `Pause Training (${pauseTraining ? "Paused" : "Active"})`
}
