import { lazy, StrictMode, Suspense, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Header, Footer, PreviewDialog } from './SiteShell.jsx';
import { AircraftHero } from './AircraftHero.jsx';
import { DepartureLoader } from './departure/DepartureLoader.jsx';
import './media/css/base.css';
import './media/css/common.css';
import './styles.css';

const FlightExperience = lazy(() => import('./flight/FlightExperience.jsx'));

const DepartureHero = lazy(() => import('./departure/DepartureHero.jsx'));

const concepts = [
  { name: 'Cinematic aircraft', Hero: AircraftHero },
  { name: '3D flight experience', Hero: FlightExperience },
  { name: 'Runway to the clouds', Hero: DepartureHero },
];

function App() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [preview, setPreview] = useState('');
  const { Hero } = concepts[activeIndex];

  return (
    <div id="top">
      <a className="skip-link" href="#main">Skip to content</a>
      <Header concepts={concepts} activeIndex={activeIndex} selectConcept={setActiveIndex} />
      <main id="main">
        <Suspense fallback={<DepartureLoader />}>
          <Hero />
        </Suspense>
        <section className="about-preview wrap" id="about" aria-labelledby="about-heading">
          <div>
            {/* <p className="section-kicker">About Vestta</p> */}
            <h2 id="about-heading">Shaping the future<br />of aviation.</h2>
          </div>
          <div className="about-intro" id="training">
            <p>Vestta Aerospace is developing a vision for a comprehensive pilot training organisation in Puducherry, India.</p>
            <a href="#contact" className="text-link">Explore pilot training <span aria-hidden="true">↗</span></a>
          </div>
        </section>
      </main>
      <Footer openPreview={setPreview} />
      <PreviewDialog title={preview} close={() => setPreview('')} />
    </div>
  );
}

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);
