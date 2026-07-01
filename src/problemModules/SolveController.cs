using Microsoft.AspNetCore.Mvc;
using System.Collections.Generic;
using System.Text.Json.Serialization;
using API.Problems.NPComplete.NPC_DFA;
using API.Problems.NPComplete.NPC_DFA.Solvers;

namespace API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class SolveController : ControllerBase
    {
        // 1. This DTO perfectly matches the JSON sent by React!
        public class ReactPayload
        {
            [JsonPropertyName("problem_id")]
            public string ProblemId { get; set; } = string.Empty;

            [JsonPropertyName("inputs")]
            public DfaInputs Inputs { get; set; } = new DfaInputs();
        }

        public class DfaInputs
        {
            public string states { get; set; } = string.Empty;
            public string alphabet { get; set; } = string.Empty;
            public string transitions { get; set; } = string.Empty;
            public string startState { get; set; } = string.Empty;
            public string acceptStates { get; set; } = string.Empty;
            public string inputString { get; set; } = string.Empty;
        }

        [HttpPost]
        public IActionResult Post([FromBody] ReactPayload payload)
        {
            if (payload.ProblemId == "dfa")
            {
                // 2. Convert React inputs into the SPADE string your DFA class expects
                // React format: transitions = "q0,0->q1\nq1,1->q2"
                // SPADE format: ({(q0,0,q1),(q1,1,q2)})
                
                var nodes = "{" + payload.Inputs.states + "}";
                var alpha = "{" + payload.Inputs.alphabet + "}";
                
                var transList = new List<string>();
                foreach (var line in payload.Inputs.transitions.Split('\n'))
                {
                    var parts = line.Split("->");
                    if (parts.Length == 2)
                    {
                        var left = parts[0].Split(',');
                        if (left.Length == 2)
                        {
                            transList.Add($"({left[0].Trim()},{left[1].Trim()},{parts[1].Trim()})");
                        }
                    }
                }
                var edges = "{" + string.Join(",", transList) + "}";
                
                var start = payload.Inputs.startState;
                var accepts = "{" + payload.Inputs.acceptStates + "}";
                var inputStr = string.IsNullOrWhiteSpace(payload.Inputs.inputString) ? "ε" : payload.Inputs.inputString;

                // Build the SPADE string: (({N},{A},{E},S,{F}),I)
                string spadeInstance = $"(({nodes},{alpha},{edges},{start},{accepts}),{inputStr})";

                // 3. Run your existing DFA logic
                var problem = new DFA(spadeInstance);
                var solver = new DFASolver();
                var steps = solver.GetSteps(spadeInstance);

                // 4. Return the string array directly to React
                return Ok(steps);
            }

            return BadRequest("Unknown problem ID");
        }
    }
}