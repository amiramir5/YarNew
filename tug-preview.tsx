import '@fontsource/vazirmatn/arabic-400.css';
import '@fontsource/vazirmatn/arabic-700.css';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { TugOfWar } from './src/components/TugOfWar';
import { studyRace } from './src/lib/studyRace';

function Demo() {
  const [mine, setMine] = useState(540);
  const [partner,setPartner] = useState(510);
  const [ended,setEnded] = useState(false);
  const result = studyRace(mine*60,partner*60,ended ? 0 : 43200,0,0);
  return <>
    <header>
      <div><small>یارنیو · پیش‌نمایش با زمان نمونه</small>
        <h1>{{me:'پسر برنده شد',partner:'دختر برنده شد',loss:'هر دو باختند',tie:'مساوی',pull:'رقابت ادامه دارد'}[result]}</h1>
      </div>
      <button onClick={() => {setEnded(false);setMine(540);setPartner(510)}}>رقابت</button>
    </header>
    <TugOfWar mine={mine * 60} partner={partner * 60} myName="امیر" partnerName="سارا" still={false} girlOnMySide={false} caption={{pull:'۳۰ دقیقه جلوتر',loss:'باخت هر دو',partner:'برد سارا',me:'برد امیر',tie:'مساوی'}[result]} result={result} />
    <footer style={{margin:'16px 0'}}>
      <button onClick={() => {setMine(600);setPartner(540);setEnded(false)}}>برد پسر</button>
      <button onClick={() => {setMine(540);setPartner(600);setEnded(false)}}>برد دختر</button>
      <button onClick={() => {setMine(420);setPartner(450);setEnded(true)}}>باخت هر دو</button>
    </footer>
    <footer><span>تو · <output>{mine.toLocaleString('fa-IR')}</output> دقیقه</span>
      <span>همراه · <output>{partner.toLocaleString('fa-IR')}</output> دقیقه</span></footer>
  </>;
}
createRoot(document.getElementById('root')!).render(<Demo />);
