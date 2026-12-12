import Frame from "./Frame"

import { Suspense, useContext } from 'react'
import { ConfigContext } from '../contexts/config-context'

export default function Frames() {

  const { config } = useContext(ConfigContext)
  // console.log("config", config)

  // console.log("Frames")

  return (
    <>
      {config.quantityFrames === 1 && (
        <div className="flex justify-center items-center max-w-full mx-auto">
          <Frame key="frame-1" id={1} />
        </div>
      )}
      {(config.quantityFrames === 2) && (
        <div className="grid grid-cols-1 lg:grid-cols-2">
          <Frame key="frame-1" id={1} />
          <Frame key="frame-2" id={2} />
        </div>
      )}
      {(config.quantityFrames === 3) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3">
          <Frame key="frame-1" id={1} />
          <Frame key="frame-2" id={2} />
          <Frame key="frame-3" id={3} />
        </div>
      )}
      {(config.quantityFrames === 4) && (
        <div className="grid grid-cols-1 lg:grid-cols-2">
          <Suspense fallback={<div>Carregando...</div>}>
            <Frame key="frame-1" id={1} />
          </Suspense>
          <Suspense fallback={<div>Carregando...</div>}>
            <Frame key="frame-2" id={2} />
          </Suspense>
          <Suspense fallback={<div>Carregando...</div>}>
            <Frame key="frame-3" id={3} />
          </Suspense>
          <Suspense fallback={<div>Carregando...</div>}>
            <Frame key="frame-4" id={4} />
          </Suspense>
        </div>
      )}
      {(config.quantityFrames === 5 || config.quantityFrames === 6) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3">
          {Array.from({ length: config.quantityFrames }, (_, index) => (
            <Suspense key={`frame-${index + 1}`} fallback={<div>Carregando...</div>}>
              <Frame id={index + 1} />
            </Suspense>
          ))}
        </div>
      )}
    </>
  )
}
