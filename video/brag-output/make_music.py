"""Original Neurobound ambient cue. No sampled recordings or external music."""
import math, struct, wave
from pathlib import Path
SR=44100
DURATION=20
# A warm D-major progression; restrained notes let product motion lead.
chords=[(0,5,(50,57,61,66)),(5,5,(47,54,59,62)),(10,5,(43,50,57,62)),(15,5,(45,52,57,61))]
events=[]
for start,dur,notes in chords:
    for j,n in enumerate(notes): events.append((start+.04*j,dur+.2,n,0.042,False))
    for k in range(8): events.append((start+.3125+k*.625,1.8,notes[k%4]+12,0.030,True))
samples=[0.0]*(SR*DURATION)
for start,duration,note,amp,pluck in events:
    f=440*2**((note-69)/12)
    for i in range(int(duration*SR)):
        idx=int(start*SR)+i
        if idx>=len(samples): break
        t=i/SR
        env=(1-math.exp(-t*(65 if pluck else 3)))*math.exp(-t*(2.7 if pluck else .12))*min(1,max(0,(duration-t)/.65))
        tone=math.sin(2*math.pi*f*t)+.23*math.sin(2*math.pi*f*2*t)+.10*math.sin(2*math.pi*f*3.003*t)
        samples[idx]+=amp*env*tone
out=Path('composition/assets/audio/neurobound-cue.wav')
with wave.open(str(out),'wb') as w:
    w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR)
    data=bytearray()
    for i,x in enumerate(samples):
        t=i/SR
        fade=min(1,t/.7,max(0,(DURATION-t)/1.9))
        right=(x*.9+(samples[max(0,i-330)]*.1))*fade
        data.extend(struct.pack('<hh',int(max(-1,min(1,x*fade))*32767),int(max(-1,min(1,right))*32767)))
    w.writeframes(data)
print(out)
