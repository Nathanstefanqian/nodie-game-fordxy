// Canvas setup
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
let width, height;

// UI Elements
const ui = {
    score: document.getElementById('score'),
    level: document.getElementById('level-label'),
    startScreen: document.getElementById('start-screen'),
    gameOverScreen: document.getElementById('game-over-screen'),
    finalScore: document.getElementById('final-score'),
    startBtn: document.getElementById('start-btn'),
    restartBtn: document.getElementById('restart-btn'),
    healthBar: document.getElementById('health-bar-fill'),
    healthText: document.getElementById('health-text')
};

// Game State
let game = {
    active: false,
    score: 0,
    level: 1,
    lastTime: 0,
    mouse: { x: 0, y: 0 },
    camera: { x: 0, y: 0 }
};

// Colors
const colors = {
    player: '#00ffff',
    enemy: '#ff0055',
    orb: '#ffff00',
    particle: '#ffffff'
};

// Resize handler
function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    if (!game.active) {
        game.mouse.x = width / 2;
        game.mouse.y = height / 2;
    }
}
window.addEventListener('resize', resize);
resize();

// Mouse handler
window.addEventListener('mousemove', (e) => {
    game.mouse.x = e.clientX;
    game.mouse.y = e.clientY;
});

// Touch handler
window.addEventListener('touchmove', (e) => {
    e.preventDefault();
    game.mouse.x = e.touches[0].clientX;
    game.mouse.y = e.touches[0].clientY;
}, { passive: false });

// Entity Classes

class Player {
    constructor() {
        this.x = width / 2;
        this.y = height / 2;
        this.radius = 15;
        this.velocity = { x: 0, y: 0 };
        this.speed = 0.1;
        this.friction = 0.92;
        this.angle = 0;
        this.health = 100;
        this.maxHealth = 100;
        this.color = colors.player;
        this.trail = [];
    }

    update() {
        // Smooth follow mouse
        const dx = game.mouse.x - this.x;
        const dy = game.mouse.y - this.y;
        
        this.velocity.x += dx * this.speed;
        this.velocity.y += dy * this.speed;
        
        this.velocity.x *= this.friction;
        this.velocity.y *= this.friction;
        
        this.x += this.velocity.x * 0.05; // Smoothing factor
        this.y += this.velocity.y * 0.05;

        // Angle
        this.angle = Math.atan2(this.velocity.y, this.velocity.x);

        // Trail
        this.trail.push({ x: this.x, y: this.y, age: 0 });
        if (this.trail.length > 20) this.trail.shift();
        this.trail.forEach(t => t.age++);

        // Update UI
        this.updateHealthUI();
    }

    updateHealthUI() {
        const pct = Math.max(0, (this.health / this.maxHealth) * 100);
        ui.healthBar.style.width = `${pct}%`;
        ui.healthText.textContent = `${Math.ceil(pct)}%`;
        
        // Color change on low health
        if (pct < 30) {
            ui.healthBar.style.background = '#ff0055';
            ui.healthBar.style.boxShadow = '0 0 10px #ff0055';
        } else {
            ui.healthBar.style.background = 'linear-gradient(90deg, #00ffff, #0099ff)';
            ui.healthBar.style.boxShadow = '0 0 10px #0ff';
        }
    }

    draw() {
        // Draw Trail
        ctx.beginPath();
        for (let i = 0; i < this.trail.length; i++) {
            const point = this.trail[i];
            const size = (i / this.trail.length) * this.radius;
            const alpha = i / this.trail.length;
            ctx.fillStyle = `rgba(0, 255, 255, ${alpha * 0.5})`;
            ctx.beginPath();
            ctx.arc(point.x, point.y, size, 0, Math.PI * 2);
            ctx.fill();
        }

        // Draw Player
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);
        
        // Glow
        ctx.shadowBlur = 20;
        ctx.shadowColor = this.color;
        
        // Shape (Triangle)
        ctx.beginPath();
        ctx.moveTo(this.radius, 0);
        ctx.lineTo(-this.radius, -this.radius * 0.7);
        ctx.lineTo(-this.radius * 0.5, 0);
        ctx.lineTo(-this.radius, this.radius * 0.7);
        ctx.closePath();
        
        ctx.fillStyle = this.color;
        ctx.fill();
        
        // Health Ring (visual indicator)
        const healthPct = this.health / this.maxHealth;
        if (healthPct < 1) {
             ctx.beginPath();
            ctx.arc(0, 0, this.radius * 1.5, 0, Math.PI * 2 * healthPct);
            ctx.strokeStyle = `rgba(0, 255, 255, ${0.3 + healthPct * 0.4})`;
            ctx.lineWidth = 2;
            ctx.stroke();
        }

        ctx.restore();
    }
}

class Projectile {
    constructor(x, y, angle, isEnemy = false) {
        this.x = x;
        this.y = y;
        this.isEnemy = isEnemy;
        const speed = isEnemy ? 3 : 15;
        this.velocity = {
            x: Math.cos(angle) * speed,
            y: Math.sin(angle) * speed
        };
        this.radius = 3;
        this.life = 100;
        this.color = isEnemy ? '#ff0055' : '#fff';
    }

    update() {
        this.x += this.velocity.x;
        this.y += this.velocity.y;
        this.life--;
    }

    draw() {
        ctx.save();
        ctx.shadowBlur = 10;
        ctx.shadowColor = this.isEnemy ? '#ff0055' : '#0ff';
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

class Enemy {
    constructor(x, y, type) {
        this.x = x;
        this.y = y;
        this.type = type; // 0: Chaser, 1: Drifter
        this.radius = type === 0 ? 15 : 25;
        this.color = colors.enemy;
        this.speed = type === 0 ? 2 + Math.random() : 1 + Math.random() * 0.5;
        this.angle = 0;
        this.rotationSpeed = (Math.random() - 0.5) * 0.1;
        this.health = type === 0 ? 1 : 3;
        
        // Shooting
        this.reloadTime = type === 0 ? 180 : 120; 
        this.timer = Math.random() * this.reloadTime;
    }

    update(player) {
        const dx = player.x - this.x;
        const dy = player.y - this.y;
        const dist = Math.hypot(dx, dy);
        
        if (this.type === 0) {
            // Chaser
            this.x += (dx / dist) * this.speed;
            this.y += (dy / dist) * this.speed;
        } else {
            // Drifter (drifts generally towards player but with inertia)
            this.x += (dx / dist) * this.speed;
            this.y += (dy / dist) * this.speed;
        }
        
        this.angle += this.rotationSpeed;
        
        // Shooting
        this.timer++;
        if (this.timer > this.reloadTime) {
             if (this.x > 0 && this.x < width && this.y > 0 && this.y < height) {
                 const angle = Math.atan2(player.y - this.y, player.x - this.x);
                 projectiles.push(new Projectile(this.x, this.y, angle, true));
                 this.timer = 0;
             }
        }
    }

    draw() {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);
        
        ctx.shadowBlur = 15;
        ctx.shadowColor = this.color;
        ctx.strokeStyle = this.color;
        ctx.lineWidth = 2;

        if (this.type === 0) {
            // Diamond
            ctx.beginPath();
            ctx.moveTo(0, -this.radius);
            ctx.lineTo(this.radius, 0);
            ctx.lineTo(0, this.radius);
            ctx.lineTo(-this.radius, 0);
            ctx.closePath();
        } else {
            // Hexagon
            ctx.beginPath();
            for (let i = 0; i < 6; i++) {
                const a = (Math.PI / 3) * i;
                const r = this.radius;
                ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
            }
            ctx.closePath();
        }
        
        ctx.stroke();
        
        // Inner fill based on health
        ctx.fillStyle = `rgba(255, 0, 85, ${0.1 * this.health})`;
        ctx.fill();

        ctx.restore();
    }
}

class Particle {
    constructor(x, y, color, speed) {
        this.x = x;
        this.y = y;
        this.color = color;
        const angle = Math.random() * Math.PI * 2;
        const velocity = Math.random() * speed;
        this.velocity = {
            x: Math.cos(angle) * velocity,
            y: Math.sin(angle) * velocity
        };
        this.alpha = 1;
        this.decay = 0.01 + Math.random() * 0.02;
        this.size = Math.random() * 3;
    }

    update() {
        this.x += this.velocity.x;
        this.y += this.velocity.y;
        this.alpha -= this.decay;
    }

    draw() {
        ctx.save();
        ctx.globalAlpha = this.alpha;
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

class Orb {
    constructor() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.radius = 8;
        this.pulse = 0;
    }

    update() {
        this.pulse += 0.05;
    }

    draw() {
        const r = this.radius + Math.sin(this.pulse) * 2;
        ctx.save();
        ctx.shadowBlur = 15;
        ctx.shadowColor = colors.orb;
        ctx.fillStyle = colors.orb;
        ctx.beginPath();
        ctx.arc(this.x, this.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

// Game Manager
let player;
let projectiles = [];
let enemies = [];
let particles = [];
let orbs = [];
let spawnTimer = 0;
let difficulty = 1;
let frame = 0;

function init() {
    player = new Player();
    projectiles = [];
    enemies = [];
    particles = [];
    orbs = [];
    game.score = 0;
    game.level = 1;
    game.active = true;
    difficulty = 1;
    frame = 0;
    
    // Spawn initial orbs
    for(let i=0; i<5; i++) orbs.push(new Orb());
    
    ui.startScreen.style.display = 'none';
    ui.gameOverScreen.style.display = 'none';
    ui.gameOverScreen.classList.add('hidden');
    ui.score.textContent = 0;
    ui.level.textContent = 'CORE LEVEL 1';
    
    loop();
}

function spawnEnemy() {
    // Spawn off-screen
    let x, y;
    if (Math.random() < 0.5) {
        x = Math.random() < 0.5 ? -50 : width + 50;
        y = Math.random() * height;
    } else {
        x = Math.random() * width;
        y = Math.random() < 0.5 ? -50 : height + 50;
    }
    
    const type = Math.random() > 0.8 ? 1 : 0; // 20% chance for big enemy
    enemies.push(new Enemy(x, y, type));
}

function createExplosion(x, y, color, count = 10) {
    for (let i = 0; i < count; i++) {
        particles.push(new Particle(x, y, color, 5));
    }
}


function loop() {
    if (!game.active) return;
    frame++;
    
    ctx.fillStyle = 'rgba(5, 5, 5, 0.3)';
    ctx.fillRect(0, 0, width, height);
    
    // Draw stars/grid background
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    for(let i=0; i<50; i++) {
        const x = (i * 137.5 + frame * 0.5) % width;
        const y = (i * 293.7 + frame * 0.2) % height;
        ctx.fillRect(x, y, 2, 2);
    }
    
    // Logic update blocks (moved from above to here to consolidate)
    player.update();
    player.draw();

    // Auto-fire
    if (game.score >= 0 && frame % Math.max(5, (20 - game.level)) === 0) {
         let nearest = null;
        let minDist = Infinity;
        enemies.forEach(e => {
            const d = Math.hypot(e.x - player.x, e.y - player.y);
            if (d < minDist) {
                minDist = d;
                nearest = e;
            }
        });

        if (nearest && minDist < 400) {
            const angle = Math.atan2(nearest.y - player.y, nearest.x - player.x);
            projectiles.push(new Projectile(player.x, player.y, angle));
             if (game.level >= 3) {
                projectiles.push(new Projectile(player.x, player.y, angle + 0.1));
                projectiles.push(new Projectile(player.x, player.y, angle - 0.1));
            }
             if (game.level >= 6) {
                projectiles.push(new Projectile(player.x, player.y, angle + 0.2));
                projectiles.push(new Projectile(player.x, player.y, angle - 0.2));
            }
        }
    }

    for (let i = projectiles.length - 1; i >= 0; i--) {
        const p = projectiles[i];
        p.update();
        p.draw();

        // Enemy Projectile Hitting Player
        if (p.isEnemy) {
             const dist = Math.hypot(p.x - player.x, p.y - player.y);
             if (dist < player.radius + p.radius) {
                 player.health -= 5;
                 createExplosion(p.x, p.y, '#ff0000', 5);
                 projectiles.splice(i, 1);
                 if (player.health <= 0) {
                     createExplosion(player.x, player.y, '#ff0000', 50);
                     gameOver();
                 }
                 continue; // Projectile destroyed, move to next
             }
        }

        if (p.life <= 0 || p.x < 0 || p.x > width || p.y < 0 || p.y > height) {
            projectiles.splice(i, 1);
        }
    }

    spawnTimer++;
    if (spawnTimer > Math.max(20, 60 - difficulty * 2)) {
        spawnEnemy();
        spawnTimer = 0;
    }
    if (frame % 600 === 0) difficulty += 0.2;

    for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
        e.update(player);
        e.draw();

        // Collision with Projectiles
        for (let pi = projectiles.length - 1; pi >= 0; pi--) {
            const p = projectiles[pi];
            if (p.isEnemy) continue; // Don't hit enemies with their own shots

            const dist = Math.hypot(p.x - e.x, p.y - e.y);
            if (dist < e.radius + p.radius) {
                // Hit
                projectiles.splice(pi, 1);
                e.health--;
                createExplosion(p.x, p.y, '#fff', 3);
                
                if (e.health <= 0) {
                    enemies.splice(i, 1);
                    createExplosion(e.x, e.y, colors.enemy, 15);
                    game.score += e.type === 0 ? 10 : 30;
                    ui.score.textContent = game.score;
                    
                    // Level up check
                    const newLevel = 1 + Math.floor(game.score / 500);
                    if (newLevel > game.level) {
                        game.level = newLevel;
                        ui.level.textContent = `CORE LEVEL ${game.level}`;
                        // Visual fanfare
                        createExplosion(player.x, player.y, '#0ff', 50);
                    }
                    break; // Enemy dead, stop checking projectiles for this enemy
                }
            }
        }
        
        // If enemy died, continue to next enemy
        if (e.health <= 0) continue;

        const pDist = Math.hypot(player.x - e.x, player.y - e.y);
        if (pDist < player.radius + e.radius) {
            // Player Hit logic
            const damage = e.type === 0 ? 10 : 20; // 10 for small, 20 for big
            player.health -= damage;
            
            // Visual feedback
            createExplosion(player.x, player.y, '#ff0000', 10);
            enemies.splice(i, 1);
            
            // Push back
            const angle = Math.atan2(player.y - e.y, player.x - e.x);
            player.velocity.x += Math.cos(angle) * 10;
            player.velocity.y += Math.sin(angle) * 10;

            if (player.health <= 0) {
                createExplosion(player.x, player.y, '#ff0000', 50);
                gameOver();
            }
        }
    }

    if (orbs.length < 3) {
        if(Math.random() < 0.02) orbs.push(new Orb());
    }
    orbs.forEach((o, i) => {
        o.update();
        o.draw();
        const dist = Math.hypot(player.x - o.x, player.y - o.y);
        if (dist < player.radius + o.radius + 50) {
            o.x += (player.x - o.x) * 0.15;
            o.y += (player.y - o.y) * 0.15;
        }
        if (dist < player.radius + o.radius) {
            orbs.splice(i, 1);
            game.score += 50;
            ui.score.textContent = game.score;
            player.health = Math.min(player.maxHealth, player.health + 10); // Heal 10
            createExplosion(o.x, o.y, colors.orb, 8);
        }
    });

    particles.forEach((p, i) => {
        p.update();
        p.draw();
        if (p.alpha <= 0) particles.splice(i, 1);
    });

    requestAnimationFrame(loop);
}

function gameOver() {
    game.active = false;
    ui.gameOverScreen.style.display = 'block';
    ui.gameOverScreen.classList.remove('hidden');
    ui.finalScore.textContent = `Final Score: ${game.score}`;
}

ui.startBtn.addEventListener('click', init);
ui.restartBtn.addEventListener('click', init);
