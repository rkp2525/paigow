import { useState, useEffect, useRef } from 'react'
import { PHASE, dealRound, setPlayerHand, undoPlayerHand, resetPlayerHand, isFoulHand, resolveRound, nextRound, SIDE_BET_AMOUNT } from './game/gameLogic.js'
import { applyHouseWay } from './game/houseWay.js'
import { initState, saveSession, appendAllTimeEntry, loadAllTimeHistory, loadDeckColor, saveDeckColor, loadBgColor, saveBgColor } from './store/gameStore.js'
import { loadMuted, setMuted, playDeal, playWin, playLoss, playPush } from './sounds.js'
import { haptic, loadHaptics, setHapticsEnabled } from './haptics.js'
import WalletBar from './components/WalletBar.jsx'
import DealerSection from './components/DealerSection.jsx'
import PlayerSection from './components/PlayerSection.jsx'
import BetControls from './components/BetControls.jsx'
import ResultOverlay from './components/ResultOverlay.jsx'
import SettingsModal from './components/SettingsModal.jsx'
import StatsModal from './components/StatsModal.jsx'
import HandHistoryModal from './components/HandHistoryModal.jsx'
import './App.css'

export default function App() {
  const [state, setState] = useState(() => initState())
  const [showSettings, setShowSettings] = useState(false)
  const [showStats, setShowStats] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [allTimeHistory, setAllTimeHistory] = useState(() => loadAllTimeHistory())
  const [deckColor, setDeckColor] = useState(() => loadDeckColor())
  const [bgColor, setBgColor] = useState(() => loadBgColor())
  const [muted, setMutedState] = useState(() => loadMuted())
  const [hapticsOn, setHapticsOn] = useState(() => loadHaptics())
  // Set after the first tap on Confirm for a fouled hand; a second tap confirms
  const [foulArmed, setFoulArmed] = useState(false)
  const pendingHistoryEntryRef = useRef(null)

  const { phase, wallet, bet, playerCards, playerBack, playerFront,
    dealerBack, dealerFront, outcome, isAceHighPaiGow, isFoul,
    foulBackName, foulFrontName, backResult, frontResult, coachingHint,
    paiGowSideBet, fortuneSideBet, paiGowSideResult, fortuneSideResult,
    handHistory, dealId, handUndo } = state

  const playerHandComplete = playerBack.length === 5 && playerFront.length === 2
  const handIsFoul = phase === PHASE.SETTING && playerHandComplete && isFoulHand(playerBack, playerFront)
  const canUndo = (handUndo?.length ?? 0) > 0
  const canReset = playerBack.length + playerFront.length > 0
  const sideTotal = (paiGowSideBet ? SIDE_BET_AMOUNT : 0) + (fortuneSideBet ? SIDE_BET_AMOUNT : 0)

  // Any change to the hands disarms a pending foul confirmation
  useEffect(() => { setFoulArmed(false) }, [playerBack, playerFront])
  const dealerRevealed = phase === 'SETTING' || phase === 'RESULT'

  // In Face Up: dealer cards are always shown in SETTING phase
  // Only show results comparison in RESULT phase
  const showDealerResult = phase === 'RESULT'

  // Persist wallet whenever it changes
  useEffect(() => {
    saveSession(state)
  }, [state.wallet, state.handHistory])

  function updateState(updater) {
    setState(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater
      saveSession(next)
      return next
    })
  }

  function handleDeal() {
    playDeal()
    haptic.deal()
    updateState(prev => dealRound({ ...prev, bet: prev.bet }))
  }

  // Deal again straight from the result screen. multiplier 2 doubles the bet.
  function handleRebet(multiplier = 1) {
    const nextBet = bet * multiplier
    if (nextBet + sideTotal > wallet) return
    playDeal()
    haptic.deal()
    updateState(prev => dealRound(nextRound({ ...prev, bet: prev.bet * multiplier })))
  }

  function handleToggleHaptics() {
    const next = !hapticsOn
    setHapticsOn(next)
    setHapticsEnabled(next)
    if (next) haptic.confirm()
  }

  function handleUndo() {
    haptic.move()
    updateState(prev => undoPlayerHand(prev))
  }

  function handleResetHand() {
    haptic.move()
    updateState(prev => resetPlayerHand(prev))
  }

  function handleToggleMute() {
    const next = !muted
    setMutedState(next)
    setMuted(next)
  }

  function handleBetChange(amount) {
    updateState(prev => ({ ...prev, bet: amount }))
  }

  function handleSideBetToggle(which) {
    updateState(prev => ({
      ...prev,
      paiGowSideBet: which === 'paiGow' ? !prev.paiGowSideBet : prev.paiGowSideBet,
      fortuneSideBet: which === 'fortune' ? !prev.fortuneSideBet : prev.fortuneSideBet,
    }))
  }

  function handleSetHand(back, front) {
    updateState(prev => {
      const assignedIds = new Set([...back.map(c => c.id), ...front.map(c => c.id)])
      const remaining = prev.playerCards.filter(c => !assignedIds.has(c.id))

      let resolvedBack = back
      let resolvedFront = front

      // Auto-fill the other hand with whatever's left once one hand is complete
      if (front.length === 2 && back.length < 5) {
        resolvedBack = [...back, ...remaining]
      } else if (back.length === 5 && front.length < 2) {
        resolvedFront = [...front, ...remaining]
      }

      return setPlayerHand(prev, resolvedBack, resolvedFront)
    })
  }

  function handleSetByHouseWay() {
    updateState(prev => {
      const { back, front } = applyHouseWay(prev.playerCards)
      return setPlayerHand(prev, back, front)
    })
    haptic.move()
  }

  // Record alltime entry exactly once per SETTING→RESULT transition, safe under StrictMode
  // and rapid double-clicks (ref is nulled after first effect run)
  useEffect(() => {
    if (state.phase === 'RESULT' && pendingHistoryEntryRef.current) {
      appendAllTimeEntry(pendingHistoryEntryRef.current)
      setAllTimeHistory(loadAllTimeHistory())
      pendingHistoryEntryRef.current = null
      if (state.outcome === 'WIN') { playWin(); haptic.win() }
      else if (state.outcome === 'LOSS') { playLoss(); haptic.loss() }
      else if (state.outcome === 'PUSH') { playPush(); haptic.push() }
    }
  }, [state.phase])

  function handleConfirmHand() {
    if (state.playerBack.length !== 5 || state.playerFront.length !== 2) return
    // Fouled hands lose the bet, so make the player confirm that deliberately
    if (isFoulHand(state.playerBack, state.playerFront) && !foulArmed) {
      haptic.warn()
      setFoulArmed(true)
      return
    }
    haptic.confirm()
    updateState(prev => {
      if (prev.phase !== 'SETTING') return prev
      const next = resolveRound(prev)
      pendingHistoryEntryRef.current = next.handHistory[0] ?? null
      return next
    })
  }

  function handleNextRound() {
    updateState(prev => nextRound(prev))
  }

  // Keyboard shortcuts: Space/Enter advances the round (Deal → Confirm → Next),
  // H sets the house way while setting. Handlers use functional setState, so the
  // listener stays correct without depending on every handler identity.
  useEffect(() => {
    function onKeyDown(e) {
      if (showSettings || showStats || showHistory) return
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      const tag = e.target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return

      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        if (phase === PHASE.BETTING) handleDeal()
        else if (phase === PHASE.SETTING) { if (playerHandComplete) handleConfirmHand() }
        else if (phase === PHASE.RESULT) handleNextRound()
      } else if ((e.key === 'h' || e.key === 'H') && phase === PHASE.SETTING) {
        e.preventDefault()
        handleSetByHouseWay()
      } else if ((e.key === 'z' || e.key === 'Z') && phase === PHASE.SETTING) {
        e.preventDefault()
        handleUndo()
      } else if ((e.key === 'r' || e.key === 'R') && phase === PHASE.SETTING) {
        e.preventDefault()
        handleResetHand()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [phase, playerHandComplete, foulArmed, showSettings, showStats, showHistory])

  function handleResetWallet(newWallet) {
    updateState(() => initState(newWallet))
    setShowSettings(false)
  }

  function handleDeckColorChange(color) {
    setDeckColor(color)
    saveDeckColor(color)
  }

  function handleBgColorChange(color) {
    setBgColor(color)
    saveBgColor(color)
  }

  return (
    <div className="app" style={{ '--deck-color': deckColor, '--felt': bgColor }}>
      {phase === PHASE.BETTING && (
        <header className="app-header">
          <div className="app-title">Face Up Pai Gow</div>
          <div className="header-right">
            <button
              className="btn-stats"
              onClick={handleToggleMute}
              title={muted ? 'Unmute' : 'Mute'}
              aria-label={muted ? 'Unmute' : 'Mute'}
            >
              {muted ? '🔇' : '🔊'}
            </button>
            <button
              className="btn-stats"
              onClick={handleToggleHaptics}
              title={hapticsOn ? 'Haptics on' : 'Haptics off'}
              aria-label={hapticsOn ? 'Turn haptics off' : 'Turn haptics on'}
              aria-pressed={hapticsOn}
              style={hapticsOn ? undefined : { opacity: 0.45 }}
            >
              📳
            </button>
            <button
              className="btn-stats"
              onClick={() => setShowStats(true)}
              title="Statistics"
              aria-label="Statistics"
            >
              📊
            </button>
            <button
              className="btn-stats"
              onClick={() => setShowHistory(true)}
              title="Hand History"
              aria-label="Hand History"
            >
              📜
            </button>
            <WalletBar wallet={wallet} handHistory={handHistory} onReset={() => setShowSettings(true)} />
          </div>
        </header>
      )}

      <main className={`game-area${phase !== PHASE.BETTING ? ' game-area-no-header' : ''}`}>
        {/* Dealer section always at top */}
        <DealerSection
          key={`d-${dealId}`}
          dealerFront={dealerFront}
          dealerBack={dealerBack}
          backResult={showDealerResult ? flipResult(backResult) : null}
          frontResult={showDealerResult ? flipResult(frontResult) : null}
          revealed={dealerRevealed}
        />

        <div className="divider" />

        {/* Player section */}
        {phase === 'BETTING' && (
          <BetControls
            bet={bet}
            wallet={wallet}
            paiGowSideBet={paiGowSideBet}
            fortuneSideBet={fortuneSideBet}
            onBetChange={handleBetChange}
            onSideBetToggle={handleSideBetToggle}
            onDeal={handleDeal}
          />
        )}

        {(phase === 'SETTING' || phase === 'RESULT') && (
          <PlayerSection
            key={`p-${dealId}`}
            phase={phase}
            playerCards={playerCards}
            playerBack={playerBack}
            playerFront={playerFront}
            onSetHand={handleSetHand}
            backResult={backResult}
            frontResult={frontResult}
          />
        )}

        {/* Setting phase controls */}
        {phase === 'SETTING' && (
          <div className="setting-controls-wrap">
            {handIsFoul && (
              <div className={`foul-warning${foulArmed ? ' foul-warning-armed' : ''}`} role="alert">
                ⚠ Foul: your front hand beats your back hand — this hand loses.
              </div>
            )}
            <div className="setting-controls">
              <button className="btn-small" onClick={handleUndo} disabled={!canUndo} title="Undo last move (Z)">
                ↶ Undo
              </button>
              <button className="btn-small" onClick={handleResetHand} disabled={!canReset} title="Clear both hands (R)">
                Reset
              </button>
              <button className="btn-houseway" onClick={handleSetByHouseWay} title="Set house way (H)">
                House Way
              </button>
              <button
                className={`btn-confirm-hand${handIsFoul ? ' btn-confirm-foul' : ''}`}
                onClick={handleConfirmHand}
                disabled={!playerHandComplete}
                title="Confirm hand (Enter)"
              >
                {!playerHandComplete
                  ? `Set All Cards (${playerBack.length + playerFront.length}/7)`
                  : handIsFoul
                    ? (foulArmed ? 'Tap to Play Foul' : 'Confirm Foul Hand')
                    : 'Confirm Hand'}
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Result overlay */}
      {phase === 'RESULT' && (
        <ResultOverlay
          outcome={outcome}
          bet={bet}
          isAceHighPaiGow={isAceHighPaiGow}
          isFoul={isFoul}
          foulBackName={foulBackName}
          foulFrontName={foulFrontName}
          coachingHint={coachingHint}
          paiGowSideBet={paiGowSideBet}
          fortuneSideBet={fortuneSideBet}
          paiGowSideResult={paiGowSideResult}
          fortuneSideResult={fortuneSideResult}
          onNext={handleNextRound}
          onRebet={() => handleRebet(1)}
          onDouble={() => handleRebet(2)}
          canRebet={bet + sideTotal <= wallet}
          canDouble={bet * 2 + sideTotal <= wallet}
          wallet={wallet}
        />
      )}

      {showStats && (
        <StatsModal
          allTimeHistory={allTimeHistory}
          onClose={() => setShowStats(false)}
        />
      )}

      {showHistory && (
        <HandHistoryModal
          handHistory={handHistory}
          onClose={() => setShowHistory(false)}
        />
      )}

      {showSettings && (
        <SettingsModal
          wallet={wallet}
          allTimeHistory={allTimeHistory}
          handHistory={handHistory}
          deckColor={deckColor}
          onDeckColorChange={handleDeckColorChange}
          bgColor={bgColor}
          onBgColorChange={handleBgColorChange}
          onSave={handleResetWallet}
          onCancel={() => setShowSettings(false)}
        />
      )}
    </div>
  )
}

// Flip a player-perspective result to dealer perspective
function flipResult(r) {
  if (r === 'WIN') return 'LOSS'
  if (r === 'LOSS') return 'WIN'
  return r
}
