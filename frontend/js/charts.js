function initCharts() {
  const canvas = document.getElementById("attendanceChart");
  if (!canvas) return;
  const ctx = canvas.getContext("2d")
  new Chart(ctx,{
    type:"doughnut",
    data:{
      labels:["Present","Absent"],
      datasets:[{
        label:"Attendance",
        data:[20,5],
        backgroundColor:[
          "#28a745",
          "#dc3545"
        ]
      }]
    },
    options:{
      responsive:true
    }
  })
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initCharts);
} else {
  initCharts();
}