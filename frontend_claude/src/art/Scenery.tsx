/** Low-poly valley at dusk with the player's adventurer beside a campfire. */
export default function Scenery() {
  return (
    <svg className="scenery" viewBox="0 0 1000 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <rect width="1000" height="300" fill="#2a2f6b" />
      <polygon points="0,0 420,0 180,130 0,90" fill="#323a7c" />
      <polygon points="420,0 1000,0 1000,80 640,120" fill="#3b3f86" />
      <polygon points="180,130 640,120 1000,80 1000,200 0,200 0,90" fill="#6a4f93" />
      <polygon points="300,200 640,120 1000,200" fill="#a15f86" />
      <g className="stars" fill="#fff4d2">
        <polygon points="120,40 124,46 120,52 116,46" /><polygon points="330,24 333,29 330,34 327,29" />
        <polygon points="560,52 564,58 560,64 556,58" /><polygon points="930,30 933,35 930,40 927,35" />
      </g>
      <polygon points="820,34 848,42 860,68 848,94 820,102 794,92 784,66 796,42" fill="#ffe7ad" />
      <polygon points="820,34 848,42 820,68 796,42" fill="#fff4d2" />
      <polygon points="260,240 440,80 470,240" fill="#4b5598" />
      <polygon points="440,80 620,240 470,240" fill="#373f7a" />
      <polygon points="440,80 478,114 454,108 440,124 424,106 410,108" fill="#e8ecff" />
      <polygon points="520,240 700,110 720,240" fill="#424b8a" />
      <polygon points="700,110 900,240 720,240" fill="#30376c" />
      <polygon points="0,220 180,160 380,240 600,200 820,230 1000,180 1000,300 0,300" fill="#2c6162" />
      <polygon points="180,160 380,240 260,300 0,300 0,220" fill="#347572" />
      <polygon points="0,260 300,230 560,275 780,240 1000,262 1000,300 0,300" fill="#1c3f49" />
      <g fill="#1f5150">
        <polygon points="900,110 868,190 900,184" /><polygon points="900,150 858,232 900,226" />
        <polygon points="960,140 934,210 960,206" /><polygon points="960,176 926,250 960,244" />
      </g>
      <g fill="#17393f">
        <polygon points="900,110 932,190 900,184" /><polygon points="900,150 942,232 900,226" />
        <polygon points="960,140 986,210 960,206" /><polygon points="960,176 994,250 960,244" />
      </g>
      <g>
        <polygon points="690,160 712,146 734,162 728,188 696,188" fill="#e8635a" />
        <polygon points="712,146 734,162 728,188 712,178" fill="#b8434a" />
        <polygon points="700,166 724,166 720,188 704,188" fill="#f3c9a0" />
        <polygon points="696,188 728,188 744,250 682,250" fill="#e8635a" />
        <polygon points="712,188 728,188 744,250 712,250" fill="#b8434a" />
        <polygon points="696,250 708,250 706,268 692,268" fill="#2a1f3d" />
        <polygon points="718,250 730,250 736,268 720,268" fill="#2a1f3d" />
        <polygon points="752,120 758,114 764,120 762,252 754,252" fill="#caa06a" />
        <g className="float">
          <polygon points="758,94 774,112 758,130 742,112" fill="#4fd1c0" />
          <polygon points="758,94 774,112 758,112" fill="#a6f2e6" />
        </g>
      </g>
      <g className="fire">
        <polygon points="790,268 812,218 824,250 832,232 846,268" fill="#f4b942" />
        <polygon points="804,268 816,240 830,268" fill="#ffe7ad" />
      </g>
      <polygon points="778,268 850,260 856,274 784,278" fill="#5a3a32" />
    </svg>
  )
}
