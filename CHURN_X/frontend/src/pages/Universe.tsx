import UniverseExplorer from '../components/UniverseExplorer'
import { PageHeader } from '../components/UI'

export default function Universe() {
  return <div className="px-4 py-8 md:px-8 lg:px-10"><PageHeader index="02" eyebrow="Signature analytical environment" title="CUSTOMER UNIVERSE" description="Each point is one real record. Position encodes tenure, monthly charges and model-estimated probability; color encodes configurable risk. No synthetic clusters or invented relationships." /><UniverseExplorer /></div>
}
