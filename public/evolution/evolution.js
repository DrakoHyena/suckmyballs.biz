import { playerInputs, playerEntity } from "/evolution/main.js"
import { dist } from "/evolution/util.js"
import { renderGame } from "/evolution/drawing.js"
import { MicroAIU8Schema, MicroAIU8Renderer, MicroAIU8Player, MicroAIU16Schema, MicroAIU16Renderer, MicroAIU16Player } from "/evolution/microai.js"
import { entities, Entity, TargetNearest, TestBModel, OrbitModel } from "/evoltuion/entity.js"

const entityOneWinsEle = document.getElementById("entityOneWins");
const entityOneImportModelEle = document.getElementById("entityOneImportModel");
const entityOneResetEle = document.getElementById("entityOneReset");
const entityTwoWinsEle = document.getElementById("entityTwoWins");
const entityTwoImportPartialModelEle = document.getElementById("entityTwoImportPartialModel");
const entityTwoExportPartialModelEle = document.getElementById("entityTwoExportPartialModel");
const entityTwoImportModelEle = document.getElementById("entityTwoImportModel");
const entityTwoExportModelEle = document.getElementById("entityTwoExportModel");
const entityTwoResetEle = document.getElementById("entityTwoReset");
const pauseTrainingEle = document.getElementById("pauseTraining");
let pauseTraining = true;

let entityOneWins = 0;
let entityTwoWins = 0;

const evoInputSchema = new MicroAIU16Schema([5, 5, 3, 3]); // xDist | yDist | health ratio | enemy health ratio
const evoOutputSchema = new MicroAIU16Schema([1, 1, 1, 1, 1, 5, 5, 1]); // up | down | left | right | firing | targX | targY | padding
const evoRenderer = new MicroAIU16Renderer(evoInputSchema, evoOutputSchema);
const evoPlayer = new MicroAIU16Player(evoInputSchema, evoOutputSchema);
const entityOnePlayer = new MicroAIU16Player(evoInputSchema, evoOutputSchema);
window.evoRenderer = evoRenderer;

function buildInputKey(self, target) {
    let unit = 1 / Math.max(window.innerWidth, window.innerHeight);
    let nx = (self.x - target.x) * unit;
    let ny = (self.y - target.y) * unit;
    const r = Math.hypot(nx, ny);
    if (r > 0) {
        const scale = Math.sqrt(r) / r;
        nx *= scale;
        ny *= scale;
    }
    let writeXDist = Math.round((nx * -.5 * 31) + 15.5);
    let writeYDist = Math.round((ny * -.5 * 31) + 15.5);
    let healthRatio = Math.round((self.health / self.maxHealth) * 7);
    let enemyRatio = Math.round((target.health / target.maxHealth) * 7);
    return [writeXDist, writeYDist, healthRatio, enemyRatio];
}

function runModelTick(self, target, modelPlayer) {
    if (modelPlayer.scalar === 0) return; // no model loaded
    const [up, down, left, right, firing, targX, targY] = modelPlayer.run(buildInputKey(self, target));

    self.targX = (targX - 15.5) / 15.5;
    self.targY = (targY - 15.5) / 15.5;
    if (up) self.vy -= self.speed;
    if (down) self.vy += self.speed;
    if (left) self.vx -= self.speed;
    if (right) self.vx += self.speed;
    if (firing) self.fire();
}

playerEntity.onDead = () => {
    playerEntity.health = playerEntity.maxHealth;
    playerEntity.x = Math.random() * window.innerWidth;
    playerEntity.y = Math.random() * window.innerHeight;
    enemy.health = enemy.maxHealth;
    entityTwoWins++;
    entityTwoWinsEle.textContent = entityTwoWins;
};

playerEntity.tick = () => {
    runModelTick(playerEntity, enemy, entityOnePlayer);
};

class EvoModel extends Entity {
    constructor(x, y, health, size) {
        super(x, y, health, size);
    }

    tick() {
        runModelTick(this, playerEntity, evoPlayer);
    }
}

let enemy = new EvoModel(window.innerWidth * .5, window.innerHeight * .5, playerEntity.maxHealth, playerEntity.size);
enemy.speed *= 1;
entities.push(enemy);
enemy.onDead = () => {
    enemy.health = enemy.maxHealth;
    enemy.x = Math.random() * window.innerWidth;
    enemy.y = Math.random() * window.innerHeight;
    enemy.team = 0;
    playerEntity.health = playerEntity.maxHealth;
    if (!pauseTraining) {
        evoPlayer.loadModel(evoRenderer.renderModel(true));
    }
    entityOneWins++;
    entityOneWinsEle.textContent = entityOneWins;
};

setInterval(() => {
    if (pauseTraining) return;
    const { up, down, left, right, firing } = playerInputs;
    const inputKey = buildInputKey(playerEntity, enemy);
    const writeXTarg = Math.round(playerEntity.targX * 15.5 + 15.5);
    const writeYTarg = Math.round(playerEntity.targY * 15.5 + 15.5);
    const outputKey = [up ? 1 : 0, down ? 1 : 0, left ? 1 : 0, right ? 1 : 0, firing ? 1 : 0, writeXTarg, writeYTarg, 0];
    evoRenderer.write(inputKey, outputKey, true);
}, 1000 / 30);



function promptAndLoad(loadFn, successMsg) {
    const str = window.prompt("Paste model string below");
    if (str === null) return;
    if (str.trim() === "") {
        alert("Import failed; empty model");
        return;
    }
    try {
        loadFn(str);
        alert(successMsg);
    } catch (err) {
        alert(`Import failed: ${err.message}`);
    }
}

entityOneImportModelEle.onclick = () => {
    promptAndLoad((str) => entityOnePlayer.loadModel(str), "Player model imported");
};

entityOneResetEle.onclick = () => {
    entityOnePlayer.data = new Uint16Array(0);
    entityOnePlayer.scalar = 0;
    entityOneWins = 0;
    entityOneWinsEle.textContent = entityOneWins;
    playerEntity.health = playerEntity.maxHealth;
};

entityTwoImportPartialModelEle.onclick = () => {
    promptAndLoad((str) => evoRenderer.loadPartial(str), "Partial model imported");
};

entityTwoExportPartialModelEle.onclick = async () => {
    await navigator.clipboard.writeText(evoRenderer.renderPartial());
    alert("Partial model exported");
};

entityTwoImportModelEle.onclick = () => {
    promptAndLoad((str) => evoPlayer.loadModel(str), "Model imported");
};

entityTwoExportModelEle.onclick = async () => {
    try {
        await navigator.clipboard.writeText(evoRenderer.renderModel(true));
        alert("Model exported");
    } catch (err) {
        alert(`Export failed: ${err.message}`);
    }
};

entityTwoResetEle.onclick = () => {
    evoRenderer.data.fill(0);
    evoPlayer.data = new Uint16Array(0);
    evoPlayer.scalar = 0;
    entityTwoWins = 0;
    entityTwoWinsEle.textContent = entityTwoWins;
    enemy.health = enemy.maxHealth;
};

pauseTrainingEle.onclick = () => {
    pauseTraining = !pauseTraining;
    pauseTrainingEle.textContent = `Pause Training (${pauseTraining ? "Paused" : "Active"})`;
};
