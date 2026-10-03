      <div className="grid grid-cols-2 gap-4">
        <label
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          Scale
          <input
            type="range"
            min="0.2"
            max="3"
            step="0.05"
            value={layer.scale || 1}
            onChange={(event) => onChange({ scale: Number(event.target.value) })}
            className="w-full mt-2"
          />
        </label>
        <label
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          Opacity
          <input
            type="range"
            min="0.05"
            max="1"
            step="0.01"
            value={layer.opacity || 1}
            onChange={(event) => onChange({ opacity: Number(event.target.value) })}
            className="w-full mt-2"
          />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <label
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          Rotation
          <input
            type="range"
            min="-45"
            max="45"
            step="1"
            value={layer.rotation || 0}
            onChange={(event) => onChange({ rotation: Number(event.target.value) })}
            className="w-full mt-2"
          />
        </label>
