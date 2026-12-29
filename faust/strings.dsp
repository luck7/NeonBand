import("stdfaust.lib");

freq = hslider("freq", 440, 20, 20000, 0.01);
gate = hslider("gate", 0, 0, 1, 0.01);
velocity = hslider("velocity", 0.8, 0, 1, 0.01);
attack = hslider("attack", 0.005, 0.001, 5, 0.001);
release = hslider("release", 0.8, 0.01, 8, 0.01);

// A rising gate produces one pluck excitation; the waveguide then rings on its own.
excitation = pm.impulseExcitation(gate);
string = pm.guitarModel(freq : pm.f2l, 0.25, excitation);
env = en.adsr(attack, 0.01, 1, release, gate);
process = string * env * velocity * 0.18;
