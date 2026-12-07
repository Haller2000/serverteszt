import { useCallback, useEffect, useRef, useState } from 'react'
import './App.css'

type Point = { x: number; y: number }
type Direction = 'up' | 'down' | 'left' | 'right'
type GameStatus = 'ready' | 'playing' | 'paused' | 'over' | 'won'
type GameState = {
  snake: Point[]
  food: Point
  status: GameStatus
  score: number
}

const BOARD_SIZE = 20
const STARTING_SNAKE: Point[] = [
  { x: 9, y: 10 },
  { x: 8, y: 10 },
  { x: 7, y: 10 },
]
const DIRECTIONS: Record<Direction, Point> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
}
const OPPOSITE: Record<Direction, Direction> = {
  up: 'down',
  down: 'up',
  left: 'right',
  right: 'left',
}

function randomFood(snake: Point[]): Point {
  const emptyCells: Point[] = []
  for (let y = 0; y < BOARD_SIZE; y += 1) {
    for (let x = 0; x < BOARD_SIZE; x += 1) {
      if (!snake.some((segment) => segment.x === x && segment.y === y)) {
        emptyCells.push({ x, y })
      }
    }
  }
  return emptyCells[Math.floor(Math.random() * emptyCells.length)] ?? { x: 0, y: 0 }
}

function App() {
  const [game, setGame] = useState<GameState>(() => ({
    snake: STARTING_SNAKE,
    food: { x: 14, y: 10 },
    status: 'ready',
    score: 0,
  }))
  const [highScore, setHighScore] = useState(() => {
    const savedScore = Number(window.localStorage.getItem('snake-high-score'))
    return Number.isFinite(savedScore) ? savedScore : 0
  })
  const highScoreRef = useRef(highScore)
  const directionRef = useRef<Direction>('right')
  const gameRef = useRef(game)

  const updateGame = useCallback((nextGame: GameState) => {
    gameRef.current = nextGame
    setGame(nextGame)
  }, [])

  const startGame = useCallback(() => {
    directionRef.current = 'right'
    updateGame({
      snake: STARTING_SNAKE,
      food: randomFood(STARTING_SNAKE),
      status: 'playing',
      score: 0,
    })
  }, [updateGame])

  const changeDirection = useCallback((nextDirection: Direction) => {
    const currentDirection = directionRef.current
    if (nextDirection === OPPOSITE[currentDirection]) return
    directionRef.current = nextDirection
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const directionKeys: Record<string, Direction> = {
        ArrowUp: 'up',
        w: 'up',
        W: 'up',
        ArrowDown: 'down',
        s: 'down',
        S: 'down',
        ArrowLeft: 'left',
        a: 'left',
        A: 'left',
        ArrowRight: 'right',
        d: 'right',
        D: 'right',
      }
      const nextDirection = directionKeys[event.key]
      if (nextDirection) {
        event.preventDefault()
        changeDirection(nextDirection)
        if (gameRef.current.status === 'ready') {
          updateGame({ ...gameRef.current, status: 'playing' })
        }
        return
      }
      if (event.code === 'Space') {
        event.preventDefault()
        const { status } = gameRef.current
        if (status === 'ready' || status === 'over' || status === 'won') {
          startGame()
        } else {
          updateGame({
            ...gameRef.current,
            status: status === 'playing' ? 'paused' : 'playing',
          })
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [changeDirection, startGame, updateGame])

  useEffect(() => {
    if (game.status !== 'playing') return

    const timer = window.setInterval(() => {
      const currentGame = gameRef.current
      const movement = DIRECTIONS[directionRef.current]
      const head = {
        x: currentGame.snake[0].x + movement.x,
        y: currentGame.snake[0].y + movement.y,
      }
      const isEating = head.x === currentGame.food.x && head.y === currentGame.food.y
      const bodyToCheck = isEating
        ? currentGame.snake
        : currentGame.snake.slice(0, -1)
      const hitWall =
        head.x < 0 || head.x >= BOARD_SIZE || head.y < 0 || head.y >= BOARD_SIZE
      const hitSelf = bodyToCheck.some(
        (segment) => segment.x === head.x && segment.y === head.y,
      )

      if (hitWall || hitSelf) {
        updateGame({ ...currentGame, status: 'over' })
        return
      }

      const snake = [head, ...bodyToCheck]
      const score = currentGame.score + (isEating ? 10 : 0)
      const status = snake.length === BOARD_SIZE * BOARD_SIZE ? 'won' : 'playing'
      if (score > highScoreRef.current) {
        highScoreRef.current = score
        setHighScore(score)
        window.localStorage.setItem('snake-high-score', String(score))
      }
      updateGame({
        snake,
        food: isEating && status !== 'won' ? randomFood(snake) : currentGame.food,
        score,
        status,
      })
    }, Math.max(75, 145 - Math.floor(game.score / 50) * 5))

    return () => window.clearInterval(timer)
  }, [game.score, game.status, updateGame])

  const togglePause = () => {
    if (game.status === 'ready' || game.status === 'over' || game.status === 'won') {
      startGame()
      return
    }
    updateGame({
      ...gameRef.current,
      status: gameRef.current.status === 'playing' ? 'paused' : 'playing',
    })
  }

  const overlayTitle =
    game.status === 'ready'
      ? 'Készen állsz?'
      : game.status === 'paused'
        ? 'Szünet'
        : game.status === 'won'
          ? 'Nyertél!'
          : 'Vége a játéknak'
  const overlayText =
    game.status === 'ready'
      ? 'Gyűjtsd be a fénylő almákat, és ne ütközz a falnak!'
      : game.status === 'paused'
        ? 'A kígyó most pihen. Folytasd, amikor készen állsz.'
        : game.status === 'won'
          ? 'Hihetetlen! Betöltötted az egész pályát.'
          : 'Szép menet! Próbáld megdönteni a rekordodat.'
  const snakePositions = new Map(
    game.snake.map((segment, index) => [`${segment.x},${segment.y}`, index]),
  )

  return (
    <main className="game-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Snake Arcade főoldal">
          <span className="brand-mark">S</span>
          <span>ARCADE<span className="brand-dot">.</span></span>
        </a>
        <span className="topbar-label"><span className="live-dot" /> KLASSZIKUS JÁTÉK</span>
      </header>

      <section className="game-layout" aria-label="Snake játék">
        <div className="game-copy">
          <p className="eyebrow"><span /> AZ ÖRÖK KLASSZIKUS</p>
          <h1>Snake<span>.</span></h1>
          <p className="intro">
            Nőj egyre nagyobbra, gyűjtsd a pontokat, és maradj játékban!
          </p>

          <div className="score-row">
            <div className="score-card">
              <span className="score-label">PONTSZÁM</span>
              <strong>{String(game.score).padStart(3, '0')}</strong>
            </div>
            <div className="score-card best-score">
              <span className="score-label">REKORD</span>
              <strong>{String(highScore).padStart(3, '0')}</strong>
            </div>
          </div>

          <div className="controls">
            <p className="section-label">IRÁNYÍTÁS</p>
            <div className="key-instructions">
              <span className="key-icon">⌨</span>
              <span>Használd a <b>nyilakat</b> vagy a <b>W A S D</b> gombokat</span>
            </div>
            <div className="key-instructions">
              <span className="key-icon">␣</span>
              <span><b>Space</b> a szünethez</span>
            </div>
          </div>

          <div className="action-row">
            <button className="primary-button" onClick={togglePause}>
              <span>{game.status === 'playing' ? 'Ⅱ' : '▶'}</span>
              {game.status === 'playing'
                ? 'Szünet'
                : game.status === 'paused'
                  ? 'Folytatás'
                  : game.status === 'ready'
                    ? 'Játék indítása'
                    : 'Új játék'}
            </button>
            <button
              className="icon-button"
              onClick={startGame}
              aria-label="Új játék indítása"
              title="Új játék"
            >
              ↻
            </button>
          </div>
        </div>

        <div className="board-panel">
          <div className="board-heading">
            <div>
              <span className="section-label">JÁTÉKTÉR</span>
              <span className="board-subtitle">20 × 20</span>
            </div>
            <span className={`status-pill status-${game.status}`}>
              <span />{game.status === 'playing' ? 'JÁTÉK' : game.status === 'paused' ? 'SZÜNET' : game.status === 'won' ? 'NYERTÉL' : game.status === 'over' ? 'VÉGE' : 'KÉSZEN ÁLL'}
            </span>
          </div>

          <div className="board-wrap">
            <div className="game-board" role="img" aria-label={`Snake játéktábla, pontszám: ${game.score}`}>
              {Array.from({ length: BOARD_SIZE * BOARD_SIZE }, (_, index) => {
                const x = index % BOARD_SIZE
                const y = Math.floor(index / BOARD_SIZE)
                const snakeIndex = snakePositions.get(`${x},${y}`)
                const isFood = game.food.x === x && game.food.y === y
                const classes = [
                  'board-cell',
                  snakeIndex === 0 ? 'snake-head' : '',
                  snakeIndex !== undefined && snakeIndex > 0 ? 'snake-body' : '',
                  isFood ? 'food-cell' : '',
                ].filter(Boolean).join(' ')
                return <div className={classes} key={`${x}-${y}`} />
              })}
            </div>
            {game.status !== 'playing' && (
              <div className="board-overlay">
                <div className="overlay-content">
                  <span className="overlay-icon">
                    {game.status === 'paused' ? 'Ⅱ' : game.status === 'over' ? '↻' : game.status === 'won' ? '★' : '▶'}
                  </span>
                  <h2>{overlayTitle}</h2>
                  <p>{overlayText}</p>
                  <button className="overlay-button" onClick={togglePause}>
                    {game.status === 'paused' ? 'Folytatás' : game.status === 'ready' ? 'Kezdjük!' : 'Újra játszom'}
                    <span>→</span>
                  </button>
                </div>
              </div>
            )}
          </div>
          <div className="board-footer">
            <span><i className="legend-snake" /> TE</span>
            <span><i className="legend-food" /> ALMA</span>
            <span className="footer-hint">KAPD EL, NE ÜTKÖZZ!</span>
          </div>

          <div className="mobile-controls" aria-label="Érintőképernyős irányítás">
            <button onClick={() => changeDirection('up')} aria-label="Fel">↑</button>
            <div>
              <button onClick={() => changeDirection('left')} aria-label="Balra">←</button>
              <button onClick={() => changeDirection('down')} aria-label="Le">↓</button>
              <button onClick={() => changeDirection('right')} aria-label="Jobbra">→</button>
            </div>
          </div>
        </div>
      </section>

      <footer className="page-footer">
        <span>EGYSZERŰEN JÓ JÁTSZANI.</span>
        <span>© SNAKE ARCADE <b>•</b> 2026</span>
      </footer>
    </main>
  )
}

export default App
