import unittest
import numpy as np
from analyze import pitch
from onsets import measure


class ListeningTest(unittest.TestCase):
    def test_reference_and_detuning(self):
        t = np.arange(9600)/48000
        for f in [55, 110, 440, 523.251, 880*2**(24/1200)]:
            x = np.sin(2*np.pi*f*t) + .4*np.sin(4*np.pi*f*t)
            self.assertLess(abs(1200*np.log2(pitch(x,48000)/f)), .3)
        self.assertIsNone(pitch(t*0,48000))
        self.assertIsNone(pitch(np.random.default_rng(1).normal(size=t.size),48000))

    def test_late_missing_and_early_hits(self):
        x = np.zeros(48000)
        x[[int(48000*.215),int(48000*.780)]] = 1
        a,b,c = measure(x,48000,[.20,.20,.50,.80])
        self.assertAlmostEqual(a['ms'],15,delta=4)
        self.assertNotIn('ms',b)
        self.assertAlmostEqual(c['ms'],-20,delta=4)


if __name__ == '__main__':
    unittest.main()
