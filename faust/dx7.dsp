import("stdfaust.lib");

freq = hslider("freq", 440, 20, 20000, 0.01);
gate = hslider("gate", 0, 0, 1, 0.01);
velocity = hslider("velocity", 0.8, 0, 1, 0.01);
ratio = hslider("ratio", 1, 0.25, 4, 0.01);
index = hslider("index", 2.5, 0, 12, 0.1);
attack = hslider("attack", 0.01, 0.001, 5, 0.001);
decay = hslider("decay", 0.25, 0.001, 5, 0.001);
sustain = hslider("sustain", 0.55, 0, 1, 0.01);
release = hslider("release", 0.8, 0.01, 8, 0.01);

env = en.adsr(attack, decay, sustain, release, gate);
mod = os.osc(freq * ratio);
carrier = os.osc(freq + mod * index * env * 20);
process = carrier * env * velocity * 0.18;
