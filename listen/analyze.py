"""Run with .venv/bin/python listen/analyze.py tests/browser/out/listen/<session>"""
import base64, json, sys
from onsets import measure
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy.signal import correlate, find_peaks

def pitch(x, rate):
    # Normalized autocorrelation. Choose the first strong period without consulting the score.
    x = x.astype(float) - x.mean()
    if np.std(x) < 1e-4:
        return None
    n = len(x)
    lag = np.arange(min(n//2, int(rate/35)))
    energy = np.r_[0., np.cumsum(x*x)]
    corr = 2*correlate(x,x,method='fft')[n-1:n-1+len(lag)] / (energy[n-lag]+energy[n]-energy[lag]+1e-12)
    peaks = find_peaks(corr, height=.75)[0]
    peaks = peaks[peaks >= rate/1800]
    if not len(peaks):
        return None
    k = peaks[corr[peaks] >= .94*max(corr[peaks])][0]
    a,b,c = corr[k-1:k+2]
    period = k + .5*(a-c)/(a-2*b+c)
    return rate/period

def analyze(path):
    m = json.loads((path/'capture.json').read_text())
    rate = m['rate']
    tracks = {}
    for i,name in enumerate(m['tracks']):
        if name not in tracks:
            tracks[name] = np.fromfile(path/f'{i}.f32','<f4')
    stereo = np.column_stack([tracks.pop('left'),tracks.pop('right')])
    sf.write(path/'mix.wav',stereo,rate,subtype='PCM_24')
    summary = {'peak':float(abs(stereo).max()), 'over':int((abs(stereo)>=1).sum())}
    m['barRmsDbfs'] = {}
    for key,x in tracks.items():
        m['barRmsDbfs'][key] = [
            round(20*np.log10(max(1e-8, float(np.sqrt(np.mean(bar*bar))))), 1)
            for bar in np.array_split(x, m['bars'])
        ]
        print(key, 'peak',round(float(abs(x).max()),3),'rms',round(float(np.std(x)),4))
    for note in m['notes']:
        start = note['time']-m['start']
        end = note['off']-m['start']
        note['at'] = start
        note['length'] = end-start
        if note['track'] not in ('take','bass') or end-start < .09:
            continue
        if any(o['track']==note['track'] and abs(o['pitch']-note['pitch'])==12 and
               0 <= note['time']-o['off'] < .25 for o in m['notes']):
            note['skip']='Recent octave overlap'
            continue
        if any(o['track']==note['track'] and o is not note and o['time']<note['off'] and o['off']>note['time'] for o in m['notes']):
            note['skip']='Simultaneous notes'
            continue
        y = tracks[note['track']][int((start+.026)*rate):int(min(end,start+.23)*rate)]
        if len(y)<rate*.06: continue
        f = pitch(y,rate)
        if f:
            note['hz'] = round(f,2)
            note['cents'] = round(1200*np.log2(f/440)-100*(note['pitch']-69),1)
    for name in ['take','bass']:
        notes = [n for n in m['notes'] if n['track']==name]
        values = [n['cents'] for n in notes if 'cents' in n]
        if values: print(name,len(values),'of',len(notes),'cents min/median/max',min(values),np.median(values),max(values))
    m['timing'] = measure(tracks['drums'],rate,[n['at'] for n in m['notes'] if n['track']=='drums']) if 'drums' in tracks else []
    errors = [abs(t['ms']) for t in m['timing'] if 'ms' in t]
    if errors:
        print('Drum attacks',len(errors),'of',len(m['timing']),'median / p95 absolute ms',np.percentile(errors,[50,95]))
    print(summary)
    (path/'analysis.json').write_text(json.dumps({**m,**summary}))
    return m,tracks,stereo


def report(path,m,tracks,stereo):
    import io
    rate=m['rate']
    views={}
    for key,x in {'mix':stereo,**tracks}.items():
        buf=io.BytesIO()
        sf.write(buf,x,rate,format='WAV',subtype='PCM_16')
        mono=x.mean(axis=1) if x.ndim==2 else x
        # Three octaves per window size to trade time resolution for bass resolution.
        cols=min(1600,round(m['duration']*50))
        pos=np.linspace(0,len(x)-1,cols).astype(int)
        spec=np.zeros((72,cols))
        for i,size in enumerate((16384,8192,4096)):
            freqs=440*2**((np.arange(24)+24*i+24-69)/12)
            bins=np.round(freqs*size/rate).astype(int)
            frames=np.lib.stride_tricks.sliding_window_view(np.pad(mono,size//2),size)
            for j in range(0,cols,50):
                fft=np.fft.rfft(frames[pos[j:j+50]]*np.hanning(size),axis=1)
                spec[i*24:i*24+24,j:j+50]=np.abs(fft[:,bins]).T*4/size
        pixels=np.clip((20*np.log10(spec+1e-9)+64)*255/56,0,255).astype('u1')
        views[key]=dict(spec=base64.b64encode(pixels).decode(),wav=base64.b64encode(buf.getvalue()).decode())
    template=Path(__file__).with_name('view.html').read_text()
    payload=json.dumps({**m,'views':views}).replace('<',r'\u003c')
    (path/'Listen.html').write_text(template.replace('__PAYLOAD__',payload))

if __name__=='__main__':
    path=Path(sys.argv[1])
    report(path,*analyze(path))
