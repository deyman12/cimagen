        <div>
          <label
            className="block text-sm font-medium mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            Colors: {colors}
          </label>
          <input
            type="range"
            min="2"
            max="32"
            value={colors}
            onChange={(e) => onColorsChange(Number(e.target.value))}
            className="w-full"
          />
        </div>
        <div>
          <label
            className="block text-sm font-medium mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            Smoothing: {smoothing}
          </label>
          <input
            type="range"
            min="0"
            max="10"
            value={smoothing}
            onChange={(e) => onSmoothingChange(Number(e.target.value))}
            className="w-full"
          />
        </div>
        <div>
          <label
            className="block text-sm font-medium mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            Detail: {detail}
          </label>
          <input
            type="range"
            min="1"
            max="10"
            value={detail}
            onChange={(e) => onDetailChange(Number(e.target.value))}
            className="w-full"
          />
        </div>
