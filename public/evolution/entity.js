import { dist } from "/evolution/util.js"

const entities = [];

class Entity {
    constructor(x, y, health, size) {
        this.maxHealth = health;
        this.health = health;
        this.size = size;

        this.x = x;
        this.y = y;
        this.vx = 0;
        this.vy = 0;

        this.speed = 5;

        this.targX = 0;
        this.targY = 0;
        this.lastShot = Date.now();

        this.range = Infinity;
        this.lifetime = 0;

        this.team = ((192 * Math.random()) | 0) + 64;
        this.tags = [];
    }

    collide() {
        for (let entity of entities) {
            if (entity.team === this.team) continue;
            if (dist(this.x, this.y, entity.x, entity.y) < Math.max(this.size, entity.size)) {
                this.health -= 1;
                entity.health -= 1;
            }
        }
    }

    friction() {
        this.x += this.vx;
        this.y += this.vy;
        this.vx *= .7
        this.vy *= .7
    }

    bounds() {
        if (this.x < this.size) {
            this.x = this.size;
            this.vx *= -2;
        } else if (this.x > window.innerWidth - this.size) {
            this.x = window.innerWidth - this.size;
            this.vx *= -2;
        }
        if (this.y < this.size) {
            this.y = this.size;
            this.vy *= -2;
        } else if (this.y > window.innerHeight - this.size) {
            this.y = window.innerHeight - this.size;
            this.vy *= -2;
        }
    }

    fire() {
        if (Date.now() - this.lastShot < 200) {
            return;
        }

        const len = Math.hypot(this.targX, this.targY);
        if (len === 0) return;

        this.lastShot = Date.now();

        const speed = 125;
        const damageCapacity = 15
        let bullet = new Entity(this.x, this.y, damageCapacity, this.size * .5)
        bullet.range = 40
        bullet.vx = this.vx + speed * (this.targX / len)
        bullet.vy = this.vy + speed * (this.targY / len)
        bullet.team = this.team;
        bullet.tags.push("bullet")
        entities.push(bullet)
    }
}

export { entities, Entity, TargetNearest, TestBModel, OrbitModel }
