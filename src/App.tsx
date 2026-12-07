import { useCallback, useEffect, useRef, useState } from 'react'
import './App.css'

type Point = { x: number; y: number }
type Direction = 'up' | 'down' | 'left' | 'right'
type Difficulty = 'easy' | 'medium' | 'hard'
type GameMode = 'classic' | 'obstacles' | 'wrap' | 'twoHeaded'
type GameStatus = 'ready' | 'playing' | 'paused' | 'over' | 'won'
type GameState = {
  snake: Point[]
  secondSnake: Point[]
  obstacles: Point[]
  food: Point
  status: GameStatus
  score: number
  direction: Direction
  secondDirection: Direction
  difficulty: Difficulty
  mode: GameMode
  boardSize: number
}

const GAME_MODES: Record<GameMode, { label: string; subtitle: string }> = {
  classic: { label: 'Klasszikus', subtitle: 'Eredeti szabályok' },
  obstacles: { label: 'Akadálypálya', subtitle: 'Kerüld ki a blokkokat' },
  wrap: { label: 'Átjáró falak', subtitle: 'A túloldalon jössz ki' },
  twoHeaded: { label: 'Kétfejű', subtitle: 'Nyilak + WASD' },
}

const DIFFICULTIES: Record<
  Difficulty,
  {
    label: string
    subtitle: string
    boardSize: number
    speed: number
    minSpeed: number
    pointsPerApple: number
  }
> = {
  easy: {
    label: 'Laza',
    subtitle: '16 × 16 · +5 pont',
    boardSize: 16,
    speed: 175,
    minSpeed: 125,
    pointsPerApple: 5,
  },
  medium: {
    label: 'Klasszikus',
    subtitle: '20 × 20 · +10 pont',
    boardSize: 20,
    speed: 130,
    minSpeed: 90,
    pointsPerApple: 10,
  },
  hard: {
    label: 'Vad tempó',
    subtitle: '24 × 24 · +20 pont',
    boardSize: 24,
    speed: 95,
    minSpeed: 65,
    pointsPerApple: 20,
  },
}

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

function randomFood(snake: Point[], boardSize: number, obstacles: Point[] = []): Point {
  const emptyCells: Point[] = []
  for (let y = 0; y < boardSize; y += 1) {
    for (let x = 0; x < boardSize; x += 1) {
      const occupiedBySnake = snake.some((segment) => segment.x === x && segment.y === y)
      const occupiedByObstacle = obstacles.some((obstacle) => obstacle.x === x && obstacle.y === y)
      if (!occupiedBySnake && !occupiedByObstacle) {
        emptyCells.push({ x, y })
      }
    }
  }
  return emptyCells[Math.floor(Math.random() * emptyCells.length)] ?? { x: 0, y: 0 }
}

function createGame(difficulty: Difficulty, mode: GameMode = 'classic'): GameState {
  const boardSize = DIFFICULTIES[difficulty].boardSize
  const center = Math.floor(boardSize / 2)
  const snake = [
    { x: center, y: center },
    { x: center - 1, y: center },
    { x: center - 2, y: center },
  ]
  const obstacles = mode === 'obstacles'
    ? Array.from({ length: 6 }, (_, index) => [
        { x: index + 4, y: 4 },
        { x: index + 4, y: boardSize - 5 },
      ]).flat()
    : []
  const headOffset = Math.floor(boardSize / 4)
  const laneOffset = Math.floor(boardSize / 8)
  const secondSnake = mode === 'twoHeaded'
    ? [
        { x: center + headOffset, y: center + laneOffset },
        { x: center + headOffset + 1, y: center + laneOffset },
        { x: center + headOffset + 2, y: center + laneOffset },
      ]
    : []
  const secondSnakeStart = mode === 'twoHeaded'
    ? [
        { x: center - headOffset, y: center - laneOffset },
        { x: center - headOffset - 1, y: center - laneOffset },
        { x: center - headOffset - 2, y: center - laneOffset },
      ]
    : []
  const primarySnake = mode === 'twoHeaded' ? secondSnakeStart : snake
  const occupied = [...primarySnake, ...secondSnake, ...obstacles]
  return {
    snake: primarySnake,
    secondSnake,
    obstacles,
    food: randomFood(occupied, boardSize, obstacles),
    status: 'ready',
    score: 0,
    direction: 'right',
    secondDirection: 'left',
    difficulty,
    mode,
    boardSize,
  }
}

function getSavedScore(key: string): number {
  const score = Number(window.localStorage.getItem(key))
  return Number.isFinite(score) && score > 0 ? score : 0
}

function getSavedHighScores(): Record<Difficulty, number> {
  return {
    easy: getSavedScore('snake-high-score-easy'),
    medium: getSavedScore('snake-high-score-medium') || getSavedScore('snake-high-score'),
    hard: getSavedScore('snake-high-score-hard'),
  }
}

function App() {
  const [difficulty, setDifficulty] = useState<Difficulty>('medium')
  const [mode, setMode] = useState<GameMode>('classic')
  const [game, setGame] = useState<GameState>(() => createGame('medium', 'classic'))
  const [highScores, setHighScores] = useState(getSavedHighScores)
  const highScoresRef = useRef(highScores)
  const directionRef = useRef<Direction>('right')
  const secondDirectionRef = useRef<Direction>('left')
  const queuedDirectionsRef = useRef<Direction[]>([])
  const secondQueuedDirectionsRef = useRef<Direction[]>([])
  const gameRef = useRef(game)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const previousSnakeRef = useRef(game.snake)
  const previousSecondSnakeRef = useRef(game.secondSnake)
  const lastStepAtRef = useRef(0)
  const stepDurationRef = useRef(DIFFICULTIES.medium.speed)

  const updateGame = useCallback((nextGame: GameState) => {
    gameRef.current = nextGame
    setGame(nextGame)
  }, [])

  const startGame = useCallback((
    nextDifficulty: Difficulty = difficulty,
    nextMode: GameMode = mode,
  ) => {
    setDifficulty(nextDifficulty)
    setMode(nextMode)
    directionRef.current = 'right'
    secondDirectionRef.current = 'left'
    queuedDirectionsRef.current = []
    secondQueuedDirectionsRef.current = []
    const nextGame = createGame(nextDifficulty, nextMode)
    previousSnakeRef.current = nextGame.snake
    previousSecondSnakeRef.current = nextGame.secondSnake
    lastStepAtRef.current = performance.now()
    stepDurationRef.current = DIFFICULTIES[nextDifficulty].speed
    updateGame({ ...nextGame, status: 'playing' })
  }, [difficulty, mode, updateGame])

  const selectDifficulty = useCallback((nextDifficulty: Difficulty) => {
    setDifficulty(nextDifficulty)
    directionRef.current = 'right'
    secondDirectionRef.current = 'left'
    queuedDirectionsRef.current = []
    secondQueuedDirectionsRef.current = []
    const nextGame = createGame(nextDifficulty, mode)
    previousSnakeRef.current = nextGame.snake
    previousSecondSnakeRef.current = nextGame.secondSnake
    lastStepAtRef.current = performance.now()
    stepDurationRef.current = DIFFICULTIES[nextDifficulty].speed
    updateGame(nextGame)
  }, [mode, updateGame])

  const selectMode = useCallback((nextMode: GameMode) => {
    setMode(nextMode)
    directionRef.current = 'right'
    secondDirectionRef.current = 'left'
    queuedDirectionsRef.current = []
    secondQueuedDirectionsRef.current = []
    const nextGame = createGame(difficulty, nextMode)
    previousSnakeRef.current = nextGame.snake
    previousSecondSnakeRef.current = nextGame.secondSnake
    lastStepAtRef.current = performance.now()
    updateGame(nextGame)
  }, [difficulty, updateGame])

  const changeDirection = useCallback((nextDirection: Direction, player = 1) => {
    const queue = player === 2 ? secondQueuedDirectionsRef.current : queuedDirectionsRef.current
    const currentDirection = player === 2 ? secondDirectionRef.current : directionRef.current
    const lastDirection = queue.at(-1) ?? currentDirection
    if (
      nextDirection === lastDirection ||
      nextDirection === OPPOSITE[lastDirection] ||
      queue.length >= 2
    ) return
    queue.push(nextDirection)
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Space') {
        event.preventDefault()
        if (event.repeat) return
        const { status } = gameRef.current
        if (status === 'ready' || status === 'over' || status === 'won') {
          startGame()
        } else {
          updateGame({
            ...gameRef.current,
            status: status === 'playing' ? 'paused' : 'playing',
          })
        }
        return
      }

      const key = event.key.toLowerCase()
      const directionKeys: Record<string, Direction> = {
        arrowup: 'up',
        arrowdown: 'down',
        arrowleft: 'left',
        arrowright: 'right',
        w: 'up',
        s: 'down',
        a: 'left',
        d: 'right',
      }
      const nextDirection = directionKeys[key]
      if (!nextDirection) return
      event.preventDefault()
      if (event.repeat) return
      const player = gameRef.current.mode === 'twoHeaded' && 'wasd'.includes(key) ? 2 : 1
      changeDirection(nextDirection, player)
      if (gameRef.current.status === 'ready') {
        updateGame({ ...gameRef.current, status: 'playing' })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [changeDirection, startGame, updateGame])

  useEffect(() => {
    if (game.status !== 'playing') return

    const settings = DIFFICULTIES[game.difficulty]
    const tickDuration = Math.max(
      settings.minSpeed,
      settings.speed - Math.floor(game.score / 60) * 4,
    )
    stepDurationRef.current = tickDuration
    const timer = window.setInterval(() => {
      const currentGame = gameRef.current
      previousSnakeRef.current = currentGame.snake
      previousSecondSnakeRef.current = currentGame.secondSnake
      lastStepAtRef.current = performance.now()
      const queuedDirection = queuedDirectionsRef.current.shift()
      if (queuedDirection) directionRef.current = queuedDirection
      const secondQueuedDirection = secondQueuedDirectionsRef.current.shift()
      if (secondQueuedDirection) secondDirectionRef.current = secondQueuedDirection

      const snakes = currentGame.mode === 'twoHeaded'
        ? [currentGame.snake, currentGame.secondSnake]
        : [currentGame.snake]
      const directions = [directionRef.current, secondDirectionRef.current]
      const moves = snakes.map((snake, index) => {
        const movement = DIRECTIONS[directions[index]]
        let head = {
          x: snake[0].x + movement.x,
          y: snake[0].y + movement.y,
        }
        const hitWall = currentGame.mode !== 'wrap' && (
          head.x < 0 ||
          head.x >= currentGame.boardSize ||
          head.y < 0 ||
          head.y >= currentGame.boardSize
        )
        if (currentGame.mode === 'wrap') {
          head = {
            x: (head.x + currentGame.boardSize) % currentGame.boardSize,
            y: (head.y + currentGame.boardSize) % currentGame.boardSize,
          }
        }
        const isEating = head.x === currentGame.food.x && head.y === currentGame.food.y
        const bodyToCheck = isEating ? snake : snake.slice(0, -1)
        const hitSelf = bodyToCheck.some(
          (segment) => segment.x === head.x && segment.y === head.y,
        )
        const hitObstacle = currentGame.obstacles.some(
          (obstacle) => obstacle.x === head.x && obstacle.y === head.y,
        )
        return { head, isEating, bodyToCheck, hitWall, hitSelf, hitObstacle }
      })
      const hitOtherSnake = moves.some((move, index) =>
        moves.some((otherMove, otherIndex) =>
          index !== otherIndex && (
            move.head.x === otherMove.head.x && move.head.y === otherMove.head.y ||
            otherMove.bodyToCheck.some(
              (segment) => segment.x === move.head.x && segment.y === move.head.y,
            )
          ),
        ),
      )

      if (moves.some((move) => move.hitWall || move.hitSelf || move.hitObstacle) || hitOtherSnake) {
        previousSnakeRef.current = []
        previousSecondSnakeRef.current = []
        updateGame({
          ...currentGame,
          snake: [],
          secondSnake: [],
          direction: directions[0],
          secondDirection: directions[1],
          status: 'over',
        })
        return
      }

      const nextSnakes = moves.map(({ head, bodyToCheck }) => [head, ...bodyToCheck])
      const ateFood = moves.some((move) => move.isEating)
      const points = DIFFICULTIES[currentGame.difficulty].pointsPerApple
      const score = currentGame.score + (ateFood ? points : 0)
      const status = nextSnakes.reduce((total, snake) => total + snake.length, 0)
        >= currentGame.boardSize ** 2
        ? 'won'
        : 'playing'
      const currentHighScore = highScoresRef.current[currentGame.difficulty]
      if (score > currentHighScore) {
        const nextHighScores = {
          ...highScoresRef.current,
          [currentGame.difficulty]: score,
        }
        highScoresRef.current = nextHighScores
        setHighScores(nextHighScores)
        window.localStorage.setItem(
          `snake-high-score-${currentGame.difficulty}`,
          String(score),
        )
      }
      updateGame({
        ...currentGame,
        snake: nextSnakes[0],
        secondSnake: nextSnakes[1] ?? [],
        food: ateFood && status !== 'won'
          ? randomFood(nextSnakes.flat(), currentGame.boardSize, currentGame.obstacles)
          : currentGame.food,
        score,
        status,
        direction: directions[0],
        secondDirection: directions[1],
      })
    }, tickDuration)

    return () => window.clearInterval(timer)
  }, [game.difficulty, game.score, game.status, updateGame])

  useEffect(() => {
    let animationFrame = 0

    const draw = () => {
      const canvas = canvasRef.current
      const context = canvas?.getContext('2d')
      if (!canvas || !context) return

      const width = canvas.clientWidth
      const pixelRatio = window.devicePixelRatio || 1
      const pixelWidth = Math.max(1, Math.round(width * pixelRatio))
      if (canvas.width !== pixelWidth || canvas.height !== pixelWidth) {
        canvas.width = pixelWidth
        canvas.height = pixelWidth
      }
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
      context.clearRect(0, 0, width, width)

      const currentGame = gameRef.current
      const boardSize = currentGame.boardSize
      const cellSize = width / boardSize
      context.fillStyle = '#fff0c4'
      context.fillRect(0, 0, width, width)
      context.beginPath()
      context.strokeStyle = '#392b6d1c'
      context.lineWidth = 1
      for (let cell = 1; cell < boardSize; cell += 1) {
        const offset = cell * cellSize
        context.moveTo(offset, 0)
        context.lineTo(offset, width)
        context.moveTo(0, offset)
        context.lineTo(width, offset)
      }
      context.stroke()

      const now = performance.now()
      const progress = currentGame.status === 'playing' && currentGame.mode !== 'wrap'
        ? Math.min(1, (now - lastStepAtRef.current) / stepDurationRef.current)
        : 1
      if (currentGame.obstacles.length > 0) {
        currentGame.obstacles.forEach((obstacle) => {
          const x = obstacle.x * cellSize
          const y = obstacle.y * cellSize
          context.fillStyle = '#171525'
          context.fillRect(x + cellSize * 0.1, y + cellSize * 0.1, cellSize * 0.8, cellSize * 0.8)
          context.fillStyle = '#ff563b'
          context.fillRect(x + cellSize * 0.2, y + cellSize * 0.2, cellSize * 0.6, cellSize * 0.6)
        })
      }
      const snakes = [currentGame.snake, currentGame.secondSnake]
      const previousSnakes = [previousSnakeRef.current, previousSecondSnakeRef.current]
      const snakeColors = ['#ff563b', '#384cff']
      snakes.forEach((snake, snakeIndex) => {
        const points = snake.map((segment, index) => {
          const previous = previousSnakes[snakeIndex][index] ?? segment
          let deltaX = segment.x - previous.x
          let deltaY = segment.y - previous.y
          if (currentGame.mode === 'wrap') {
            if (deltaX > boardSize / 2) deltaX -= boardSize
            if (deltaX < -boardSize / 2) deltaX += boardSize
            if (deltaY > boardSize / 2) deltaY -= boardSize
            if (deltaY < -boardSize / 2) deltaY += boardSize
          }
          let x = previous.x + deltaX * progress
          let y = previous.y + deltaY * progress
          if (currentGame.mode === 'wrap') {
            x = ((x % boardSize) + boardSize) % boardSize
            y = ((y % boardSize) + boardSize) % boardSize
          }
          return {
            x: (x + 0.5) * cellSize,
            y: (y + 0.5) * cellSize,
          }
        })
        if (points.length > 1) {
          const drawSnakeStroke = (color: string, lineWidth: number) => {
            context.beginPath()
            context.moveTo(points[0].x, points[0].y)
            for (let index = 1; index < points.length; index += 1) {
              const point = points[index]
              const previous = points[index - 1]
              const crossesWrap = currentGame.mode === 'wrap' && (
                Math.abs(point.x - previous.x) > width / 2 ||
                Math.abs(point.y - previous.y) > width / 2
              )
              if (crossesWrap) {
                context.strokeStyle = color
                context.lineWidth = lineWidth
                context.stroke()
                context.beginPath()
                context.moveTo(point.x, point.y)
                continue
              }

              const nextPoint = points[index + 1]
              const nextCrossesWrap = nextPoint && currentGame.mode === 'wrap' && (
                Math.abs(nextPoint.x - point.x) > width / 2 ||
                Math.abs(nextPoint.y - point.y) > width / 2
              )
              if (nextPoint && !nextCrossesWrap) {
                context.quadraticCurveTo(
                  point.x,
                  point.y,
                  (point.x + nextPoint.x) / 2,
                  (point.y + nextPoint.y) / 2,
                )
              } else {
                context.lineTo(point.x, point.y)
              }
            }
            context.lineCap = 'round'
            context.lineJoin = 'round'
            context.lineWidth = lineWidth
            context.strokeStyle = color
            context.stroke()
          }

          drawSnakeStroke('#171525', cellSize * 0.88)
          drawSnakeStroke(snakeColors[snakeIndex], cellSize * 0.72)
          drawSnakeStroke('#ffe75b99', cellSize * 0.11)
        }

        if (points.length > 0) {
          const head = points[0]
          context.beginPath()
          context.arc(head.x, head.y, cellSize * 0.43, 0, Math.PI * 2)
          context.fillStyle = '#ffe75b'
          context.fill()

          const forward = DIRECTIONS[snakeIndex === 0
            ? currentGame.direction
            : currentGame.secondDirection]
          const side = { x: -forward.y, y: forward.x }
          for (const sideOffset of [-1, 1]) {
            const eyeX = head.x + (forward.x * 0.11 + side.x * sideOffset * 0.19) * cellSize
            const eyeY = head.y + (forward.y * 0.11 + side.y * sideOffset * 0.19) * cellSize
            context.beginPath()
            context.arc(eyeX, eyeY, cellSize * 0.115, 0, Math.PI * 2)
            context.fillStyle = '#fffaff'
            context.fill()
            context.beginPath()
            context.arc(
              eyeX + forward.x * cellSize * 0.035,
              eyeY + forward.y * cellSize * 0.035,
              cellSize * 0.052,
              0,
              Math.PI * 2,
            )
            context.fillStyle = '#29204d'
            context.fill()
          }
        }
      })

      const foodX = (currentGame.food.x + 0.5) * cellSize
      const foodY = (currentGame.food.y + 0.53) * cellSize
      const pulse = 1 + Math.sin(now / 170) * 0.055
      context.save()
      context.translate(foodX, foodY)
      context.scale(pulse, pulse)
      context.beginPath()
      context.ellipse(0, cellSize * 0.07, cellSize * 0.31, cellSize * 0.29, 0, 0, Math.PI * 2)
      context.fillStyle = '#384cff'
      context.fill()
      context.beginPath()
      context.ellipse(-cellSize * 0.1, cellSize * 0.01, cellSize * 0.15, cellSize * 0.19, 0.4, 0, Math.PI * 2)
      context.fillStyle = '#91a5ff'
      context.fill()
      context.beginPath()
      context.ellipse(cellSize * 0.13, -cellSize * 0.27, cellSize * 0.12, cellSize * 0.065, -0.5, 0, Math.PI * 2)
      context.fillStyle = '#ffe75b'
      context.fill()
      context.beginPath()
      context.moveTo(0, -cellSize * 0.2)
      context.lineTo(cellSize * 0.015, -cellSize * 0.34)
      context.strokeStyle = '#35265b'
      context.lineWidth = Math.max(1, cellSize * 0.045)
      context.stroke()
      context.restore()

      animationFrame = window.requestAnimationFrame(draw)
    }

    draw()
    return () => window.cancelAnimationFrame(animationFrame)
  }, [])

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
        ? 'Pihenő!'
        : game.status === 'won'
          ? 'Micsoda menet!'
          : 'Hoppá, bumm!'
  const overlayText =
    game.status === 'ready'
      ? 'Kapd el az almát, növessz hosszú kígyót, és vigyázz a kanyarokkal!'
      : game.status === 'paused'
        ? 'A kígyó szusszan egyet. Indulhat tovább?'
        : game.status === 'won'
          ? 'Betöltötted az egész kertet. Ez aztán a teljesítmény!'
          : 'Ennek a körnek vége, de a rekord még vár rád.'
  const statusLabel =
    game.status === 'playing'
      ? 'NYOMÁS'
      : game.status === 'paused'
        ? 'PIHENŐ'
        : game.status === 'won'
          ? 'NYERTÉL!'
          : game.status === 'over'
            ? 'BAMM!'
            : 'KÉSZEN ÁLL'

  return (
    <main className="game-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Snake Shift főoldal">
          <span className="brand-mark">↗</span>
          <span>FLIP<span className="brand-dot">/</span>SNAKE</span>
        </a>
        <span className="topbar-note"><span className="sparkle">✳</span> RÉGI SZABÁLYOK <b>ÚJ SEBESSÉG</b></span>
      </header>

      <section className="game-stage" aria-label="Snake játék">
        <div className="game-copy">
          <p className="eyebrow"><span>✳</span> ARCADE / PÁLYATESZT 04</p>
          <h1>SNAKE<br /><em>SHIFT</em><span className="title-star">✳</span></h1>
          <p className="intro">
            Egy falat. Egy kígyó. Egy rossz kanyar, és kezdheted elölről.
          </p>
        </div>

        <div className="score-row">
          <div className="score-card score-current">
            <span className="score-label">PONTSZÁM / MOST</span>
            <strong>{String(game.score).padStart(3, '0')}</strong>
            <span className="score-doodle">EZ A KÖR ↗</span>
          </div>
          <div className="score-card score-best">
            <span className="score-label">REKORD / {difficulty.toUpperCase()}</span>
            <strong>{String(highScores[difficulty]).padStart(3, '0')}</strong>
            <span className="score-doodle">EBBEN A MÓDBAN</span>
          </div>
        </div>

        <div className="board-panel">
          <div className="board-heading">
            <div>
              <span className="section-label">JÁTÉKTÉR</span>
              <span className="board-subtitle">{game.boardSize} × {game.boardSize}</span>
            </div>
            <span className={`status-pill status-${game.status}`}>
              <span />{statusLabel}
            </span>
          </div>

          <div className="board-wrap">
            <canvas
              ref={canvasRef}
              className="game-board"
              role="img"
              aria-label={`Snake játéktábla, pontszám: ${game.score}`}
            />
            {game.status !== 'playing' && (
              <div className="board-overlay">
                <div className="overlay-content">
                  <span className="overlay-icon">
                    {game.status === 'paused' ? 'Ⅱ' : game.status === 'over' ? '↻' : game.status === 'won' ? '✦' : '◉'}
                  </span>
                  <h2>{overlayTitle}</h2>
                  <p>{overlayText}</p>
                  <button className="overlay-button" onClick={togglePause}>
                    {game.status === 'paused'
                      ? 'Folytassuk!'
                      : game.status === 'ready'
                        ? 'Kezdjük!'
                        : 'Újra játszom'}
                    <span>→</span>
                  </button>
                </div>
              </div>
            )}
          </div>
          <div className="board-footer">
            <span><i className="legend-snake" /> KÍGYÓ</span>
            <span><i className="legend-food" /> FALAT</span>
            {mode === 'obstacles' && <span><i className="legend-obstacle" /> AKADÁLY</span>}
            <span className="footer-hint">FALAT ÉRTÉKE <b>+{DIFFICULTIES[difficulty].pointsPerApple}</b></span>
          </div>

          <div className="mobile-controls" aria-label="Érintőképernyős irányítás">
            <button onClick={() => changeDirection('up')} aria-label="Fel">↑</button>
            <div>
              <button onClick={() => changeDirection('left')} aria-label="Balra">←</button>
              <button onClick={() => changeDirection('down')} aria-label="Le">↓</button>
              <button onClick={() => changeDirection('right')} aria-label="Jobbra">→</button>
            </div>
          </div>
          {mode === 'twoHeaded' && (
            <div className="mobile-controls second-mobile-controls" aria-label="Második kígyó irányítása">
              <span>2. KÍGYÓ</span>
              <button onClick={() => changeDirection('up', 2)} aria-label="Második kígyó fel">↑</button>
              <div>
                <button onClick={() => changeDirection('left', 2)} aria-label="Második kígyó balra">←</button>
                <button onClick={() => changeDirection('down', 2)} aria-label="Második kígyó le">↓</button>
                <button onClick={() => changeDirection('right', 2)} aria-label="Második kígyó jobbra">→</button>
              </div>
            </div>
          )}
          <span className="board-sticker">NO<br />BRAKES</span>
          <span className="board-coordinate">GRID {String(game.boardSize).padStart(2, '0')}</span>
        </div>

        <div className="game-controls">
          <div className="difficulty-picker">
            <p className="section-label">VÁLASSZ NEHÉZSÉGET <span>↘</span></p>
            <div className="difficulty-options">
              {(Object.keys(DIFFICULTIES) as Difficulty[]).map((level, index) => (
                <button
                  className={`difficulty-card ${difficulty === level ? 'is-selected' : ''}`}
                  key={level}
                  onClick={() => selectDifficulty(level)}
                  aria-pressed={difficulty === level}
                >
                  <span className="difficulty-index">0{index + 1}</span>
                  <span className="difficulty-name">{DIFFICULTIES[level].label}</span>
                  <small>{DIFFICULTIES[level].boardSize} × {DIFFICULTIES[level].boardSize}</small>
                  <b>+{DIFFICULTIES[level].pointsPerApple}<i> / FALAT</i></b>
                </button>
              ))}
            </div>
          </div>

          <div className="mode-picker">
            <p className="section-label">VÁLASSZ JÁTÉKMÓDOT <span>✳</span></p>
            <div className="mode-options">
              {(Object.keys(GAME_MODES) as GameMode[]).map((gameMode, index) => (
                <button
                  className={`mode-card ${mode === gameMode ? 'is-selected' : ''}`}
                  key={gameMode}
                  onClick={() => selectMode(gameMode)}
                  aria-pressed={mode === gameMode}
                >
                  <span className="difficulty-index">0{index + 1}</span>
                  <span className="difficulty-name">{GAME_MODES[gameMode].label}</span>
                  <small>{GAME_MODES[gameMode].subtitle}</small>
                </button>
              ))}
            </div>
          </div>

          <div className="controls">
            <div className="control-heading">
              <span className="section-label">IRÁNYÍTÁS</span>
              <span className="control-scribble">{mode === 'twoHeaded' ? 'két kígyó, két vezérlés' : 'figyelj a kanyarra'}</span>
            </div>
            <p><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd><span> / </span><kbd>←</kbd><kbd>↑</kbd><kbd>→</kbd><kbd>↓</kbd></p>
            {mode === 'twoHeaded' && <p><span>WASD: kék · nyilak: narancs</span></p>}
            <p><kbd>SPACE</kbd><span> szünet / folytatás</span></p>
          </div>

          <div className="action-row">
            <button className="primary-button" onClick={togglePause}>
              <span>{game.status === 'playing' ? 'Ⅱ' : '↗'}</span>
              {game.status === 'playing'
                ? 'SZÜNET'
                : game.status === 'paused'
                  ? 'FOLYTATOM'
                  : game.status === 'ready'
                    ? 'RAJTA!'
                    : 'MÉG EGY KÖR'}
            </button>
            <button
              className="icon-button"
              onClick={() => startGame()}
              aria-label="Új játék indítása"
              title="Új játék"
            >
              ↻
            </button>
          </div>
        </div>
      </section>

      <footer className="page-footer">
        <span>NE HARAPD LE A FARKAD <b>✳</b> KAPD EL A FALATOT</span>
        <span>FLIP/SNAKE · 01-ES JÁTÉKOS</span>
      </footer>
    </main>
  )
}

export default App
