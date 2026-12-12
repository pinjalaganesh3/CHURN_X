import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import Intro from './components/Intro'
import { LoadingState } from './components/UI'

const CommandCenter = lazy(() => import('./pages/CommandCenter'))
const Universe = lazy(() => import('./pages/Universe'))
const Dataset = lazy(() => import('./pages/Dataset'))
const EDA = lazy(() => import('./pages/EDA'))
const Reactor = lazy(() => import('./pages/Reactor'))
const Scanner = lazy(() => import('./pages/Scanner'))
const Evaluation = lazy(() => import('./pages/Evaluation'))
const Retention = lazy(() => import('./pages/Retention'))

export default function App() {
  return <><Intro /><Suspense fallback={<div className="p-10"><LoadingState label="Loading workspace" /></div>}><Routes><Route element={<Layout />}>
    <Route index element={<CommandCenter />} />
    <Route path="universe" element={<Universe />} />
    <Route path="dataset" element={<Dataset />} />
    <Route path="eda" element={<EDA />} />
    <Route path="reactor" element={<Reactor />} />
    <Route path="scanner" element={<Scanner />} />
    <Route path="evaluation" element={<Evaluation />} />
    <Route path="retention" element={<Retention />} />
  </Route></Routes></Suspense></>
}
