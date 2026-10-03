      <div className="grid grid-cols-2 gap-4">
        <div>
          <label
            className="block text-sm font-medium mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            Font Size
          </label>
          <input
            type="range"
            min="16"
            max="96"
            step="1"
            value={layer.fontSize}
            onChange={(event) => onChange({ fontSize: Number(event.target.value) })}
            className="w-full"
          />
        </div>
        <div>
          <label
            className="block text-sm font-medium mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            Opacity
          </label>
          <input
            type="range"
            min="0.05"
            max="1"
            step="0.01"
            value={layer.opacity}
            onChange={(event) => onChange({ opacity: Number(event.target.value) })}
            className="w-full"
          />
        </div>
      </div>
