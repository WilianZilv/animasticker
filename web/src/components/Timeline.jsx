function formatTime(seconds) {
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins}:${secs.toString().padStart(2, '0')}`
}

export default function Timeline({
  timelineRef,
  videoDuration,
  startTime,
  endTime,
  selectedDuration,
  maxSelectableDuration,
  getTimelinePosition,
  onTimelineClick,
  onStartDrag,
  onEndDrag,
  onRangeDrag
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-nowrap justify-center items-center gap-2 text-sm">

        <div className="flex items-center gap-2 px-3 py-1.5 bg-emerald-50 rounded-lg border border-emerald-100 flex-shrink-0 whitespace-nowrap">
          <span className="text-gray-700 font-semibold">Duração: {formatTime(selectedDuration)}</span>
          <span className="text-gray-500">/</span>
          <span className="text-gray-600">{formatTime(maxSelectableDuration)} máx</span>
        </div>

      </div>
      <div
        ref={timelineRef}
        className="relative h-12 bg-gray-200 rounded-lg cursor-pointer overflow-hidden border border-gray-200 touch-manipulation select-none"
        onClick={onTimelineClick}
      >
        {/* Régua com intervalos de 1s - dentro da timeline */}
        {videoDuration > 0 && (
          <div className="absolute inset-x-0 bottom-0 h-5 pointer-events-none z-10">
            {Array.from({ length: Math.ceil(videoDuration) + 1 }, (_, i) => i).map((s) => (
              <div
                key={s}
                className="absolute bottom-0 flex flex-col items-center -translate-x-1/2"
                style={{ left: `${getTimelinePosition(s)}%` }}
              >
                {(s % 2 === 0 || videoDuration <= 10) && (
                  <span className="text-[9px] text-gray-600 font-medium mb-0.5 whitespace-nowrap" style={{ textShadow: '0 0 2px white, 0 1px 1px white' }}>
                    {formatTime(s)}
                  </span>
                )}
                <div className={`bg-gray-500/80 ${s % 5 === 0 ? 'w-px h-2.5' : 'w-px h-1.5'}`} />
              </div>
            ))}
          </div>
        )}
        <div
          className="absolute top-0 left-0 h-full bg-blue-400 opacity-30"
          style={{ width: `${getTimelinePosition(videoDuration)}%` }}
        />
        <div
          className="absolute top-0 h-full bg-emerald-500 opacity-60 cursor-grab active:cursor-grabbing hover:opacity-70 z-0 transition-opacity touch-manipulation"
          style={{
            left: `${getTimelinePosition(startTime)}%`,
            width: `${getTimelinePosition(endTime) - getTimelinePosition(startTime)}%`,
          }}
          onMouseDown={onRangeDrag}
          onTouchStart={(e) => { e.preventDefault(); onRangeDrag(e.nativeEvent); }}
        />
        <div
          className="absolute top-0 h-full w-2 bg-emerald-600 cursor-grab active:cursor-grabbing z-20 hover:bg-emerald-700 rounded touch-manipulation min-w-[16px]"
          style={{ left: `${getTimelinePosition(startTime)}%` }}
          onMouseDown={onStartDrag}
          onTouchStart={(e) => { e.preventDefault(); onStartDrag(e.nativeEvent); }}
        >
          <div className="absolute top-0 left-1/2 transform -translate-x-1/2 -translate-y-full bg-gray-800 text-white text-xs px-2 py-1 rounded font-medium whitespace-nowrap">
            {formatTime(startTime)}
          </div>
        </div>
        <div
          className="absolute top-0 h-full w-2 bg-emerald-600 cursor-grab active:cursor-grabbing z-20 hover:bg-emerald-700 rounded touch-manipulation min-w-[16px]"
          style={{ left: `${getTimelinePosition(endTime)}%` }}
          onMouseDown={onEndDrag}
          onTouchStart={(e) => { e.preventDefault(); onEndDrag(e.nativeEvent); }}
        >
          <div className="absolute top-0 left-1/2 transform -translate-x-1/2 -translate-y-full bg-gray-800 text-white text-xs px-2 py-1 rounded font-medium whitespace-nowrap">
            {formatTime(endTime)}
          </div>
        </div>
      </div>
      {selectedDuration > maxSelectableDuration && (
        <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg">
          <svg className="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <p className="text-sm font-medium">
            A duração selecionada excede {formatTime(maxSelectableDuration)} (máx. 5s no sticker)
          </p>
        </div>
      )}
    </div>
  )
}
