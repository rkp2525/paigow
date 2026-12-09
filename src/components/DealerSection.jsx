import Card from './Card.jsx'
import HandLabel from './HandLabel.jsx'
import { sortForDisplay } from '../game/cards.js'

export default function DealerSection({ dealerFront, dealerBack, backResult, frontResult, revealed }) {
  // Deal delays follow the dealt order (not the display-sorted order) so a
  // later re-sort at RESULT never changes a card's animation timing.
  const front = revealed ? sortForDisplay(dealerFront) : dealerFront
  const back = revealed ? sortForDisplay(dealerBack) : dealerBack

  return (
    <div className="dealer-section">
      <div className="section-title">Dealer</div>

      <div className="hand-group">
        <div className="hand-sublabel">Front Hand (2-card)</div>
        <div className="card-row">
          {revealed
            ? front.map(c => <Card key={c.id} card={c} small dealIndex={dealerFront.indexOf(c)} />)
            : [0, 1].map(i => <Card key={i} faceDown small />)
          }
        </div>
        {revealed && <HandLabel cards={front} is2Card result={frontResult} />}
      </div>

      <div className="hand-group">
        <div className="hand-sublabel">Back Hand (5-card)</div>
        <div className="card-row">
          {revealed
            ? back.map(c => <Card key={c.id} card={c} small dealIndex={2 + dealerBack.indexOf(c)} />)
            : [0, 1, 2, 3, 4].map(i => <Card key={i} faceDown small />)
          }
        </div>
        {revealed && <HandLabel cards={back} is2Card={false} result={backResult} />}
      </div>
    </div>
  )
}
