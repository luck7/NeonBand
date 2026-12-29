import("stdfaust.lib");

freq = hslider("freq", 440, 20, 20000, 0.01);
gate = hslider("gate", 0, 0, 1, 0.01);
velocity = hslider("velocity", 0.8, 0, 1, 0.01);
cutoff = hslider("cutoff", 3200, 40, 18000, 10);
attack = hslider("attack", 0.005, 0.001, 5, 0.001);
decay = hslider("decay", 0.25, 0.001, 5, 0.001);
sustain = hslider("sustain", 0.55, 0, 1, 0.01);
release = hslider("release", 0.4, 0.01, 8, 0.01);

env = en.adsr(attack, decay, sustain, release, gate);
partial = os.osc(freq * 2.01) * 0.35 + os.osc(freq * 3.98) * 0.15;
source = (os.osc(freq) + partial) * env * velocity * 0.12;
process = source : fi.lowpass(2, cutoff);
