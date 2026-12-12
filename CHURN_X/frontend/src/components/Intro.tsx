import { AnimatePresence, motion } from 'motion/react'
import { lazy, Suspense, useEffect, useState } from 'react'
import { useSettings } from '../hooks/useSettings'

const OpeningScene = lazy(() => import('./scenes/OpeningScene'))

export default function Intro() {
  const [visible, setVisible] = useState(() => sessionStorage.getItem('churnx-intro') !== 'seen')
  const { reducedMotion, lowPerformance, webgl } = useSettings()
  function dismiss() { sessionStorage.setItem('churnx-intro', 'seen'); setVisible(false) }
  useEffect(() => {
    if (!visible) return
    const timer = window.setTimeout(dismiss, reducedMotion ? 500 : 4300)
    return () => window.clearTimeout(timer)
  }, [visible, reducedMotion])

  return <AnimatePresence>{visible && <motion.div className="fixed inset-0 z-[100] overflow-hidden bg-[#050607]" initial={{ opacity: 1 }} exit={{ opacity: 0, scale: 1.04 }} transition={{ duration: .7, ease: [0.16, 1, 0.3, 1] }} role="dialog" aria-label="CHURN X opening sequence">
    {webgl && !lowPerformance && <div className="absolute inset-0 opacity-80"><Suspense fallback={null}><OpeningScene intro /></Suspense></div>}
    <div className="relative flex h-full flex-col justify-between p-6 md:p-10">
      <div className="flex items-center justify-between"><motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="font-display text-xl font-semibold tracking-[-.06em]">CHURN<span className="text-signal">//</span>X</motion.div><button onClick={dismiss} className="button-ghost border border-white/15">Skip intro</button></div>
      <div className="max-w-6xl">
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: .4 }} className="micro-label mb-5">Customer retention intelligence / decorative data sculpture</motion.div>
        <h1 className="display-title text-[clamp(3rem,8.5vw,9rem)]">
          <span className="block overflow-hidden"><motion.span className="block" initial={{ y: '110%' }} animate={{ y: 0 }} transition={{ delay: .6, duration: .9, ease: [0.16, 1, 0.3, 1] }}>CUSTOMERS LEAVE.</motion.span></span>
          <span className="block overflow-hidden text-[#8E9299]"><motion.span className="block" initial={{ y: '110%' }} animate={{ y: 0 }} transition={{ delay: .8, duration: .9, ease: [0.16, 1, 0.3, 1] }}>DATA LEAVES CLUES.</motion.span></span>
        </h1>
      </div>
      <div className="flex items-end justify-between"><p className="micro-label max-w-xs">Particles are illustrative only.<br />Analytical results begin inside the workstation.</p><motion.div initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: reducedMotion ? .1 : 3.6 }} className="mb-1 h-px w-24 origin-left bg-signal md:w-52" /></div>
    </div>
  </motion.div>}</AnimatePresence>
}
