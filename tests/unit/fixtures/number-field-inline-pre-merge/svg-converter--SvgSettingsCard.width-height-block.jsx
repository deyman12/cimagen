        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              className="block text-xs font-medium mb-1"
              style={{ color: "var(--text-secondary)" }}
            >
              Width
            </label>
            <input
              type="number"
              value={width}
              onChange={(e) => onWidthChange(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg text-sm border-none"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                color: "var(--text-primary)",
              }}
            />
          </div>
          <div>
            <label
              className="block text-xs font-medium mb-1"
              style={{ color: "var(--text-secondary)" }}
            >
              Height
            </label>
            <input
              type="number"
              value={height}
              onChange={(e) => onHeightChange(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg text-sm border-none"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                color: "var(--text-primary)",
              }}
            />
          </div>
        </div>
